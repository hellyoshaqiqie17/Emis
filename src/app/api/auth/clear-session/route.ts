import { NextResponse } from "next/server";
import { SCHOOL_SCOPE_COOKIE, SESSION_COOKIE } from "@/lib/auth";

export async function GET() {
  const configured = process.env.APP_URL?.trim();
  let res: NextResponse;

  if (configured) {
    try {
      res = NextResponse.redirect(new URL("/login", new URL(configured).origin));
    } catch {
      res = new NextResponse(null, {
        status: 307,
        headers: { Location: "/login" },
      });
    }
  } else {
    res = new NextResponse(null, {
      status: 307,
      headers: { Location: "/login" },
    });
  }

  res.cookies.delete(SESSION_COOKIE);
  res.cookies.delete(SCHOOL_SCOPE_COOKIE);
  return res;
}
