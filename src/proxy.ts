export { auth as proxy } from "@/auth";

export const config = {
  matcher: [
    "/((?!login|api/auth|api/health|api/linkedin/callback|api/webhooks/unipile|_next/static|_next/image|favicon.ico).*)",
  ],
};
