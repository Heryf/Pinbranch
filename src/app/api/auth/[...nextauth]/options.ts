import { NextAuthOptions } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import { prisma } from "@/lib/prisma";
import { DefaultSession } from "next-auth";

// 扩展 Session 类型
declare module "next-auth" {
  interface Session {
    user: {
      id: string;
    } & DefaultSession["user"]
  }
}

// 安全：禁止硬编码回退密钥。
// 原先的 `process.env.NEXTAUTH_SECRET || "固定字符串"` 会让任何人
// 用源码里公开的密钥伪造出合法的管理员 JWT，是最高危的漏洞之一。
// 未配置时直接拒绝启动，强制部署方设置环境变量（openssl rand -base64 32）。
const authSecret = process.env.NEXTAUTH_SECRET;
if (!authSecret) {
  throw new Error(
    "NEXTAUTH_SECRET 未配置：请在环境变量中设置高强度随机字符串后再启动服务（例如 `openssl rand -base64 32`）。"
  );
}

export const authOptions: NextAuthOptions = {
  secret: authSecret,
  providers: [
    CredentialsProvider({
      name: "Email Password",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" }
      },
      async authorize(credentials) {
        if (!credentials?.email || !credentials?.password) {
          throw new Error("Please enter email and password");
        }

        const adminEmail = process.env.ADMIN_EMAIL;
        const adminPassword = process.env.ADMIN_PASSWORD;

        if (credentials.email !== adminEmail || credentials.password !== adminPassword) {
          throw new Error("Email or password is incorrect");
        }

        return {
          id: "admin",
          email: adminEmail,
          name: "Admin"
        };
      }
    })
  ],
  callbacks: {
    async session({ session, token }) {
      // 注意：禁止在此打印 session / token，避免 JWT 等敏感凭据写入服务端日志
      if (session.user && token?.sub) {
        session.user.id = token.sub;
      }
      return session;
    },
    async jwt({ token, user }) {
      return token;
    },
  }
};
