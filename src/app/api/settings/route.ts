import { prisma } from '@/lib/prisma';
import { NextResponse } from 'next/server';
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/options";
import { defaultSettings } from '@/lib/defaultSettings';


export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** 允许写入的设置项白名单，避免请求体塞入任意 key 污染数据库 */
const ALLOWED_SETTING_KEYS = new Set(defaultSettings.map((setting) => setting.key));
/** key → 声明分组：新建设置项时按声明落库，避免被兜底成 basic 组 */
const SETTING_GROUP_BY_KEY = new Map(defaultSettings.map((setting) => [setting.key, setting.group]));
/** 允许的设置分组 */
const ALLOWED_GROUPS = new Set(['basic', 'seo', 'feature', 'analytics']);
/**
 * 会被直接拼进 <script> 的统计 ID（见 components/analytics/Analytics.tsx 与
 * @next/third-parties 的 GoogleAnalytics）。只保留字母 / 数字 / 连字符，
 * 防止后台误填或恶意构造出 `";alert(1);//` 这类存储型 XSS。
 */
const SCRIPT_INJECTED_ID_KEYS = new Set(['googleAnalyticsId', 'clarityId']);

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const group = searchParams.get('group');
    
    // 获取所有设置
    const settings = group 
      ? await prisma.siteSetting.findMany({ where: { group } })
      : await prisma.siteSetting.findMany();

    
    // 将设置转换为键值对格式
    const formattedSettings = settings.reduce((acc: Record<string, string>, setting) => {
      acc[setting.key] = setting.value || '';
      return acc;
    }, {});


    // 以 defaultSettings 作为兜底（按 group 过滤），再用数据库值覆盖，
    // 避免未初始化的设置项缺失，同时不再硬编码覆盖 enableSearch
    // （此前硬编码会导致后台无法真正关闭搜索功能）
    const defaults = defaultSettings.reduce((acc: Record<string, string>, setting) => {
      if (!group || setting.group === group) {
        acc[setting.key] = String(setting.value ?? '');
      }
      return acc;
    }, {} as Record<string, string>);

    // 合并默认值和数据库值（数据库值优先）
    const result = {
      ...defaults,
      ...formattedSettings,
    };

    // 显式设置 no-store 缓存头，防止浏览器 / Vercel CDN 缓存旧数据
    return NextResponse.json(result, {
      headers: {
        'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
        'Pragma': 'no-cache',
      },
    });
  } catch (error) {
    console.error('Failed to get settings:', error);
    return NextResponse.json({ 
      error: 'Failed to get settings',
      details: error instanceof Error ? error.message : 'Unknown error'
    }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session) {
      return NextResponse.json({ error: "Please login" }, { status: 401 });
    }

    const data = await request.json();

    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      return NextResponse.json({ error: 'Invalid settings payload' }, { status: 400 });
    }

    const targetGroup = ALLOWED_GROUPS.has(data.group) ? data.group : 'basic';

    try {
      const updatedSettings = [];

      for (const [key, value] of Object.entries(data)) {
        // 跳过非设置字段（如 group 等辅助字段）
        if (key === 'group') continue;

        // 安全：只允许写入 defaultSettings 中声明过的键，防止任意键值注入
        if (!ALLOWED_SETTING_KEYS.has(key)) {
          continue;
        }

        // 值统一为字符串，避免对象 / 数组造成意料外的序列化结果
        const rawValue =
          value === null || value === undefined
            ? ''
            : typeof value === 'object'
              ? JSON.stringify(value)
              : String(value);

        const normalizedValue = SCRIPT_INJECTED_ID_KEYS.has(key)
          ? rawValue.replace(/[^A-Za-z0-9-]/g, '')
          : rawValue;

        const existingSetting = await prisma.siteSetting.findUnique({
          where: { key }
        });
      
        if (existingSetting) {
          const updated = await prisma.siteSetting.update({
            where: { key },
            data: {
              value: normalizedValue
            }
          });
          updatedSettings.push(updated);
        } else {
          // 按 defaultSettings 声明的分组落库：后台保存时 body 不带 group，
          // 若沿用兜底 'basic' 会把 feature 新键建到 basic 组，导致
          // GET ?group=feature 查不到、后台设置页永远回显默认值。
          const keyGroup = SETTING_GROUP_BY_KEY.get(key) || targetGroup;
          const created = await prisma.siteSetting.create({
            data: {
              key,
              value: normalizedValue,
              type: 'string',
              group: keyGroup,
            }
          });
          updatedSettings.push(created);
        }
      }


      return NextResponse.json({ 
        message: 'Settings saved',
        results: updatedSettings
      }, {
        headers: {
          'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
        },
      });
    } catch (dbError) {
      console.error('Database operation failed:', dbError);
      return NextResponse.json({ 
        error: 'Database operation failed',
        details: dbError instanceof Error ? dbError.message : 'Unknown error'
      }, { status: 500 });
    }
  } catch (error) {
    console.error('API error:', error);
    return NextResponse.json({ 
      error: 'Failed to save settings',
      details: error instanceof Error ? error.message : 'Unknown error'
    }, { status: 500 });
  }
}
