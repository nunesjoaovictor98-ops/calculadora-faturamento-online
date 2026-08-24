import { createHmac, timingSafeEqual } from "crypto";

export type AppUser = { username: string; password: string; name?: string };

const COOKIE_NAME = "calc_session";

function getSecret() {
  return process.env.AUTH_SECRET || "";
}

export function getUsers(): AppUser[] {
  const raw = process.env.APP_USERS;
  if (!raw) return [];
  try {
    const users = JSON.parse(raw) as AppUser[];
    return Array.isArray(users)
      ? users.filter((u) => u?.username && u?.password)
      : [];
  } catch {
    return [];
  }
}

function b64url(input: string) {
  return Buffer.from(input).toString("base64url");
}

function sign(value: string) {
  const secret = getSecret();
  if (!secret) throw new Error("AUTH_SECRET não configurado");
  return createHmac("sha256", secret).update(value).digest("base64url");
}

export function makeSession(username: string) {
  const payload = JSON.stringify({ username, exp: Date.now() + 12 * 60 * 60 * 1000 });
  const encoded = b64url(payload);
  return `${encoded}.${sign(encoded)}`;
}

export function verifySession(token?: string | null): { username: string } | null {
  if (!token || !getSecret()) return null;
  const [encoded, signature] = token.split(".");
  if (!encoded || !signature) return null;
  const expected = sign(encoded);
  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8"));
    if (!parsed.username || !parsed.exp || Date.now() > parsed.exp) return null;
    return { username: String(parsed.username) };
  } catch {
    return null;
  }
}

export { COOKIE_NAME };
