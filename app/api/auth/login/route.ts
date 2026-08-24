import { NextResponse } from "next/server";
import { COOKIE_NAME, getUsers, makeSession } from "@/lib/auth-server";

export async function POST(request: Request) {
  const users = getUsers();
  if (users.length === 0 || !process.env.AUTH_SECRET) {
    return NextResponse.json(
      { error: "Autenticação ainda não configurada no servidor." },
      { status: 503 }
    );
  }

  const body = await request.json().catch(() => ({}));
  const username = String(body.username || "").trim();
  const password = String(body.password || "");
  const user = users.find((u) => u.username === username && u.password === password);

  if (!user) {
    return NextResponse.json({ error: "Usuário ou senha inválidos." }, { status: 401 });
  }

  const response = NextResponse.json({ username: user.username, name: user.name || user.username });
  response.cookies.set(COOKIE_NAME, makeSession(user.username), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: 60 * 60 * 12,
    path: "/",
  });
  return response;
}
