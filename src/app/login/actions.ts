"use server";

import { headers } from "next/headers";
import { AuthError } from "next-auth";
import { signIn, signOut } from "@/auth";
import { isRateLimited } from "@/lib/rate-limit";

function loginIp(headerList: Headers) {
  return (
    headerList.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    headerList.get("x-real-ip")?.trim() ||
    "local"
  );
}

export async function loginAction(formData: FormData) {
  const headerList = await headers();
  const ip = loginIp(headerList);
  if (isRateLimited(`login:${ip}`, 8, 10 * 60 * 1000)) {
    return { error: "Wait a few minutes, then try again" };
  }
  try {
    await signIn("credentials", {
      email: String(formData.get("email") ?? ""),
      password: String(formData.get("password") ?? ""),
      redirectTo: "/",
    });
  } catch (error) {
    if (error instanceof AuthError) {
      if (isRateLimited(`login:${ip}`, 8, 10 * 60 * 1000)) {
        return { error: "Wait a few minutes, then try again" };
      }
      return { error: "Email or password is wrong" };
    }
    throw error;
  }
}

export async function signOutAction() {
  await signOut({ redirectTo: "/login" });
}
