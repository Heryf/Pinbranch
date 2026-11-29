import { prisma } from '@/lib/prisma';
import { NextResponse } from 'next/server';
import { createHash } from 'node:crypto';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * 轻量数据版本端点（前后端近实时同步的心跳）
 *
 * 只返回两个指纹字符串，不返回任何业务数据：
 * - settings：SiteSetting / Image / SettingImage 的「行数 + 最大 updatedAt」
 * - content ：Collection / Folder / Bookmark 的「行数 + 最大 updatedAt」
 *
 * 性能（Vercel Hobby 用量约束）：
 * - 6 次 aggregate 合并为单条 SQL（一次往返，降低 Active CPU）；
 * - 响应允许 s-maxage=5 + stale-while-revalidate=10 的边缘短缓存，
 *   多标签页/多访客的轮询在 CDN 合并，Function Invocations 不随访客数线性增长；
 *   （禁止设置 no-store——那会让每个标签页每次轮询都回源。）
 * - 前端可见时 10s / 闲置 30s 轮询，指纹变化才拉业务数据。
 */
const stamp = (count: number, updatedAt: Date | null | undefined) =>
  `${count}:${updatedAt ? updatedAt.getTime() : 0}`;

/** 只对外暴露哈希指纹，不泄露数据库行数与时间戳等内部信息 */
const fingerprint = (parts: string[]) =>
  createHash('sha256').update(parts.join('|')).digest('hex').slice(0, 16);

interface VersionRow {
  ss_count: number;
  ss_max: Date | null;
  img_count: number;
  img_max: Date | null;
  si_count: number;
  col_count: number;
  col_max: Date | null;
  fol_count: number;
  fol_max: Date | null;
  bm_count: number;
  bm_max: Date | null;
}

export async function GET() {
  // 边缘短缓存：合并 5 秒窗口内的所有轮询请求；SWR 10 秒内在后台续期
  const headers = {
    'Cache-Control': 'public, s-maxage=5, stale-while-revalidate=10',
  };

  try {
    // 单条 SQL 一次往返拿到全部 6 张表的 count + max(updatedAt)
    const [row] = await prisma.$queryRaw<VersionRow[]>`
      SELECT
        (SELECT COUNT(*)::int FROM "SiteSetting")       AS ss_count,
        (SELECT MAX("updatedAt") FROM "SiteSetting")    AS ss_max,
        (SELECT COUNT(*)::int FROM "Image")             AS img_count,
        (SELECT MAX("updatedAt") FROM "Image")          AS img_max,
        (SELECT COUNT(*)::int FROM "SettingImage")      AS si_count,
        (SELECT COUNT(*)::int FROM "Collection")        AS col_count,
        (SELECT MAX("updatedAt") FROM "Collection")     AS col_max,
        (SELECT COUNT(*)::int FROM "Folder")            AS fol_count,
        (SELECT MAX("updatedAt") FROM "Folder")         AS fol_max,
        (SELECT COUNT(*)::int FROM "Bookmark")          AS bm_count,
        (SELECT MAX("updatedAt") FROM "Bookmark")       AS bm_max
    `;

    const settings = fingerprint([
      stamp(row.ss_count, row.ss_max),
      stamp(row.img_count, row.img_max),
      `si:${row.si_count}`,
    ]);

    const content = fingerprint([
      stamp(row.col_count, row.col_max),
      stamp(row.fol_count, row.fol_max),
      stamp(row.bm_count, row.bm_max),
    ]);

    return NextResponse.json({ settings, content }, { headers });
  } catch (error) {
    console.error('sync version failed:', error);
    // 失败时返回固定指纹，前端会保持现状而不是疯狂刷新
    return NextResponse.json({ settings: 'unavailable', content: 'unavailable' }, { headers });
  }
}
