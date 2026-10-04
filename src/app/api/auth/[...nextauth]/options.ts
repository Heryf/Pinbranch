import { NextAuthOptions } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import { prisma } from "@/lib/prisma";
import { DefaultSession } from "next-auth";
import { getAuthSecret } from "@/lib/auth/secret";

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
// 现改为延迟解析（见 src/lib/auth/secret.ts）：既去掉了公开密钥，
// 又不会因为构建期缺少环境变量而中断 next build。
export const authOptions: NextAuthOptions = {
  get secret() {
    return getAuthSecret();
  },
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
