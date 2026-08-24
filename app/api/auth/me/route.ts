import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { COOKIE_NAME, getUsers, verifySession } from "@/lib/auth-server";

export async function GET() {
  const store = await cookies();
  const session = verifySession(store.get(COOKIE_NAME)?.value);
  if (!session) return NextResponse.json({ authenticated: false }, { status: 401 });
  const user = getUsers().find((u) => u.username === session.username);
  if (!user) return NextResponse.json({ authenticated: false }, { status: 401 });
  return NextResponse.json({ authenticated: true, username: user.username, name: user.name || user.username });
}
