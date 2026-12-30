import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { headers } from "next/headers";
import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { appUrl } from "@/lib/app-url";
import { allowRate } from "@/lib/rate-limit";
import { prisma } from "@/lib/prisma";

if (!process.env.AUTH_URL?.trim() && process.env.APP_URL?.trim()) {
  process.env.AUTH_URL = process.env.APP_URL.trim();
}

const credentialsSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8),
});

export const { handlers, auth, signIn, signOut } = NextAuth({
  trustHost: true,
  session: { strategy: "jwt" },
  pages: { signIn: "/login" },
  providers: [
    Credentials({
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      authorize: async (credentials) => {
        const headerList = await headers();
        const ip =
          headerList.get("x-forwarded-for")?.split(",")[0]?.trim() ||
          headerList.get("x-real-ip")?.trim() ||
          "local";
        if (!allowRate(`login:${ip}`, 8, 10 * 60 * 1000)) return null;

        const parsed = credentialsSchema.safeParse(credentials);
        if (!parsed.success) return null;

        const user = await prisma.user.findUnique({
          where: { email: parsed.data.email.toLowerCase() },
        });
        if (!user) return null;

        const matches = await bcrypt.compare(parsed.data.password, user.passwordHash);
        if (!matches) return null;

        return { id: user.id, email: user.email, name: user.name };
      },
    }),
  ],
  callbacks: {
    authorized({ auth, request }) {
      const path = request.nextUrl.pathname;
      if (
        path.startsWith("/login") ||
        path.startsWith("/apply") ||
        path.startsWith("/privacy") ||
        path.startsWith("/benchmark") ||
        path.startsWith("/api/auth") ||
        path.startsWith("/api/health") ||
        path.startsWith("/api/apply") ||
        path.startsWith("/api/benchmark") ||
        path.startsWith("/api/realtime") ||
        path === "/api/linkedin/callback" ||
        path.startsWith("/api/webhooks/unipile")
      ) {
        return true;
      }
      if (auth) return true;
      const login = appUrl("/login");
      const nextPath = `${request.nextUrl.pathname}${request.nextUrl.search}`;
      login.searchParams.set("callbackUrl", nextPath.startsWith("/") ? nextPath : "/");
      return NextResponse.redirect(login);
    },
    jwt({ token, user }) {
      if (user?.id) token.sub = user.id;
      return token;
    },
    session({ session, token }) {
      if (session.user && token.sub) session.user.id = token.sub;
      return session;
    },
  },
});
