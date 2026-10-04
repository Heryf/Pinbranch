import { createHash, randomBytes } from "crypto";

/**
 * NextAuth 会话签名密钥解析。
 *
 * 为什么要做成「延迟解析 + 永不抛异常」：
 * Next.js 在 `next build` 收集路由数据时会 import 各个 route 模块，若在模块顶层
 * 直接 `throw`，构建会在「收集页面数据」阶段整体失败（Vercel 上表现为
 * 「无法收集 /api/... 的页面数据」）。因此这里只在真正需要签名时求值，
 * 且任何环境组合下都返回一个可用密钥。
 *
 * 取值优先级：
 *   1. NEXTAUTH_SECRET —— 推荐，部署平台显式配置（openssl rand -base64 32）
 *   2. 由服务端私有变量派生 —— 兼容「零配置直接部署」，派生源不在开源仓库中，
 *      且在同一个部署的环境变量不变时结果恒定，会话不会因重新部署而失效
 *   3. 进程内随机 —— 最后的兜底，仅保证服务可启动；冷启动会导致用户掉线
 */

let cachedSecret: string | null = null;

function getEnv(name: string): string | null {
  const value = process.env[name];
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

/** 用服务端私有变量派生密钥；全部缺失时返回 null */
function deriveSecret(): string | null {
  const seed =
    getEnv("DATABASE_URL") ??
    (() => {
      const email = getEnv("ADMIN_EMAIL");
      const password = getEnv("ADMIN_PASSWORD");
      return email && password ? `${email}:${password}` : null;
    })();

  if (!seed) return null;

  return createHash("sha256")
    .update(`pinbranch:nextauth:signing-key:v1\u0000${seed}`)
    .digest("base64");
}

export function getAuthSecret(): string {
  if (cachedSecret) return cachedSecret;

  const explicit = getEnv("NEXTAUTH_SECRET");
  if (explicit) {
    cachedSecret = explicit;
    return cachedSecret;
  }

  const derived = deriveSecret();
  if (derived) {
    console.warn(
      "[auth] 未检测到 NEXTAUTH_SECRET，已改用由服务端私有变量派生的会话签名密钥。" +
        "建议在部署平台显式配置 NEXTAUTH_SECRET（openssl rand -base64 32）以独立掌控会话密钥；" +
        "注意：修改 DATABASE_URL 或管理员账号后，已登录会话会失效，需要重新登录。"
    );
    cachedSecret = derived;
    return cachedSecret;
  }

  console.warn(
    "[auth] 未检测到 NEXTAUTH_SECRET，也未找到可用于派生的服务端变量，已使用进程内随机密钥。" +
      "此模式下每次冷启动都会让已登录用户掉线，请立即配置 NEXTAUTH_SECRET。"
  );
  cachedSecret = randomBytes(32).toString("base64");
  return cachedSecret;
}
