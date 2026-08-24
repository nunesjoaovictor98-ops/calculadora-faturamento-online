export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || "https://njuxmvzhlvucjzcmotry.supabase.co";
export const SUPABASE_PUBLISHABLE_KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || "sb_publishable_8HfGNVNenOyKlF-JVL6YFw_YtDt085r";

export type SupabaseSession = {
  access_token: string;
  refresh_token: string;
  expires_in: number;
  expires_at?: number;
  token_type: string;
  user: {
    id: string;
    email?: string;
    user_metadata?: Record<string, unknown>;
  };
};

const SESSION_KEY = "absoluta_supabase_session";

export function getStoredSession(): SupabaseSession | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as SupabaseSession;
  } catch {
    return null;
  }
}

export function storeSession(session: SupabaseSession | null) {
  if (typeof window === "undefined") return;
  if (!session) localStorage.removeItem(SESSION_KEY);
  else localStorage.setItem(SESSION_KEY, JSON.stringify(session));
}

async function authFetch(path: string, init: RequestInit = {}) {
  return fetch(`${SUPABASE_URL}/auth/v1${path}`, {
    ...init,
    headers: {
      apikey: SUPABASE_PUBLISHABLE_KEY,
      "Content-Type": "application/json",
      ...(init.headers || {}),
    },
  });
}

export async function signInWithPassword(email: string, password: string) {
  const res = await authFetch("/token?grant_type=password", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.msg || data?.error_description || data?.message || "Usuário ou senha inválidos.");
  const session = data as SupabaseSession;
  storeSession(session);
  return session;
}

export async function refreshSession(session: SupabaseSession) {
  const res = await authFetch("/token?grant_type=refresh_token", {
    method: "POST",
    body: JSON.stringify({ refresh_token: session.refresh_token }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    storeSession(null);
    return null;
  }
  const next = data as SupabaseSession;
  storeSession(next);
  return next;
}

export async function ensureSession() {
  const session = getStoredSession();
  if (!session) return null;
  const expiresAt = session.expires_at || 0;
  if (expiresAt && expiresAt * 1000 > Date.now() + 60_000) return session;
  return refreshSession(session);
}

export async function signOut(session?: SupabaseSession | null) {
  if (session?.access_token) {
    await authFetch("/logout", {
      method: "POST",
      headers: { Authorization: `Bearer ${session.access_token}` },
    }).catch(() => undefined);
  }
  storeSession(null);
}

export async function loadCloudState<T>(session: SupabaseSession): Promise<T | null> {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/user_app_data?select=data&user_id=eq.${encodeURIComponent(session.user.id)}&limit=1`, {
    headers: {
      apikey: SUPABASE_PUBLISHABLE_KEY,
      Authorization: `Bearer ${session.access_token}`,
      Accept: "application/json",
    },
    cache: "no-store",
  });
  if (!res.ok) throw new Error("Não foi possível carregar os dados sincronizados.");
  const rows = await res.json();
  return rows?.[0]?.data ?? null;
}

export async function saveCloudState<T>(session: SupabaseSession, state: T) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/user_app_data?on_conflict=user_id`, {
    method: "POST",
    headers: {
      apikey: SUPABASE_PUBLISHABLE_KEY,
      Authorization: `Bearer ${session.access_token}`,
      "Content-Type": "application/json",
      Prefer: "resolution=merge-duplicates,return=minimal",
    },
    body: JSON.stringify({ user_id: session.user.id, data: state, updated_at: new Date().toISOString() }),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(text || "Não foi possível salvar os dados sincronizados.");
  }
}
