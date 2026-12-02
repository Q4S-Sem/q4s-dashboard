import { NextResponse, type NextRequest } from "next/server";

// Uitloggen via een gewone link (GET): werkt ook in het alleen-lezen v2,
// waar server-actions (POST) geblokkeerd zijn. Wist alleen de sessie-cookie.
export function GET(request: NextRequest) {
  const res = NextResponse.redirect(new URL("/login", request.url));
  res.cookies.delete({ name: "q4s_session", path: "/" });
  return res;
}
