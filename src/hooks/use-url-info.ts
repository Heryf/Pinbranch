"use client";

/**
 * 新建 / 编辑书签时的 URL 元数据抓取（链路 A 前端部分）
 *
 * 三个弹窗共用，保证行为一致：
 * 1. 请求发出的同时立刻用「域名 + https://domain/favicon.ico」回填表单，
 *    0 秒解除 loading，用户可以马上继续编辑或保存；
 * 2. 真实标题到达后「静默替换」，但只覆盖仍是自动值的字段，
 *    用户已经手填的内容不会被冲掉；
 * 3. 前端 3 秒硬超时（AbortController）强制结束，按钮变「重新获取」；
 * 4. 抓取失败只返回 null 交给调用方 toast 轻提示，绝不阻塞保存。
 *
 * 竞态防护（代码审查加固）：
 * - 每次请求自带独立定时器，互不 clearTimeout，旧请求不会失去 3 秒兜底；
 * - 只保留「最新在途请求」的句柄，旧请求 / 已关闭弹窗的请求静默结束，
 *   不写表单、不提前复位 fetching、不弹多余的失败提示；
 * - 回填时校验表单 URL 未变，避免改了网址后旧站点的响应覆盖新值。
 *
 * 不新增任何定时轮询请求，只在用户点击「获取信息」时发一次请求。
 */

import { useCallback, useEffect, useRef, useState, type Dispatch, type SetStateAction } from "react";

export interface UrlInfo {
  title: string;
  description: string;
  icon: string;
  icons: string[];
  error?: string;
}

type AutoFields = { title: string; description: string; icon: string };
type FormWithFields = { title: string; description: string; icon: string; url?: string };

const HARD_TIMEOUT_MS = 3000;

function normalizeUrl(rawUrl: string): string {
  const withScheme = /^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`;
  return new URL(withScheme).href;
}

export function useUrlInfo<T extends FormWithFields>(
  setFormData: Dispatch<SetStateAction<T>>
) {
  // 字段常量可见：抓取失败时仍可手填并保存（原两步式 UI 会挡住手填路径）
  const hasLoadedInfo = true;
  const [fetching, setFetching] = useState(false);
  const [hasFetched, setHasFetched] = useState(false);
  const [availableIcons, setAvailableIcons] = useState<string[]>([]);
  const autoRef = useRef<AutoFields>({ title: "", description: "", icon: "" });
  // 只保存「最新一次在途请求」的取消句柄；每次请求自带独立 3s 定时器
  const activeRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      activeRef.current?.abort();
      activeRef.current = null;
    };
  }, []);

  /** 只覆盖「仍为空 / 仍是上一次自动填入值」的字段；URL 已改则丢弃旧响应 */
  const apply = useCallback((next: AutoFields, expectedUrl: string) => {
    const old = autoRef.current;
    const untouched = (value: string, prevAuto: string) => !value || value === prevAuto;
    setFormData((prev) => {
      const currentUrl = (prev as T & { url?: string }).url;
      if (currentUrl) {
        try {
          if (normalizeUrl(currentUrl) !== expectedUrl) return prev;
        } catch {
          return prev;
        }
      }
      // 幂等赋值：只在本次回填真正生效时推进自动值基线
      autoRef.current = next;
      return {
        ...prev,
        title: untouched(prev.title, old.title) ? next.title : prev.title,
        description: untouched(prev.description, old.description) ? next.description : prev.description,
        icon: untouched(prev.icon, old.icon) ? next.icon : prev.icon,
      } as T;
    });
  }, [setFormData]);

  /**
   * UrlInfo = 成功；null = 真实失败（调用方轻提示）；
   * undefined = 已被关闭弹窗 / 新请求取代，静默结束，不惊扰用户。
   */
  const fetchInfo = useCallback(async (rawUrl: string): Promise<UrlInfo | null | undefined> => {
    let url: string;
    let domain: string;
    try {
      url = normalizeUrl(rawUrl);
      domain = new URL(url).hostname;
    } catch {
      return null;
    }

    const favicon = `https://${domain}/favicon.ico`;

    // 1) 立即回填默认值：0 秒解除 loading，字段可继续编辑
    apply({ title: domain, description: "", icon: favicon }, url);
    setAvailableIcons([favicon]);
    setHasFetched(true);
    setFetching(true);

    // 2) 每次请求独立的 3 秒硬超时；只登记最新请求的取消句柄。
    //    不主动 abort 旧请求，避免制造一次多余的失败提示；旧请求由自身定时器收束。
    const controller = new AbortController();
    activeRef.current = controller;
    const timer = setTimeout(() => controller.abort(), HARD_TIMEOUT_MS);

    try {
      const response = await fetch("/api/url-info", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url }),
        signal: controller.signal,
      });
      const data: UrlInfo = await response.json();
      if (!response.ok) throw new Error(data.error || "获取网址信息失败");

      // 已关闭弹窗 / 已被新请求取代：丢弃结果，不写表单、不弹提示
      if (activeRef.current !== controller) return undefined;

      // 3) 真实值静默替换（用户手填字段保持不动）
      apply({
        title: data.title || domain,
        description: data.description || "",
        icon: data.icon || favicon,
      }, url);
      setAvailableIcons(data.icons?.length ? data.icons : [favicon]);
      return data;
    } catch {
      // 被取消 / 取代的请求静默结束；只有真实失败才交给调用方 toast
      if (activeRef.current !== controller) return undefined;
      return null;
    } finally {
      clearTimeout(timer);
      // 只有最新请求负责收尾，避免旧请求提前把 fetching 置回 false
      if (activeRef.current === controller) {
        activeRef.current = null;
        setFetching(false);
      }
    }
  }, [apply]);

  const reset = useCallback(() => {
    activeRef.current?.abort();
    activeRef.current = null;
    autoRef.current = { title: "", description: "", icon: "" };
    setFetching(false);
    setHasFetched(false);
    setAvailableIcons([]);
  }, []);

  return { fetching, hasFetched, hasLoadedInfo, availableIcons, fetchInfo, reset };
}
