"use client";

import { FormEvent, ReactNode, useEffect, useState } from "react";
import { ChartBar, EnvelopeSimple, LockKey } from "@phosphor-icons/react";
import { ensureSession, signInWithPassword, signOut, type SupabaseSession } from "@/lib/supabase";

type SessionUser = { id: string; email: string; name: string; session: SupabaseSession };

export function AuthGate({ children }: { children: (user: SessionUser, logout: () => Promise<void>) => ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    ensureSession()
      .then((session) => {
        if (!session) return;
        const email = session.user.email || "usuario";
        const name = String(session.user.user_metadata?.name || email.split("@")[0]);
        setUser({ id: session.user.id, email, name, session });
      })
      .finally(() => setLoading(false));
  }, []);

  async function login(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    const form = new FormData(e.currentTarget);
    try {
      const session = await signInWithPassword(String(form.get("email") || "").trim(), String(form.get("password") || ""));
      const email = session.user.email || "usuario";
      const name = String(session.user.user_metadata?.name || email.split("@")[0]);
      setUser({ id: session.user.id, email, name, session });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível entrar.");
    } finally {
      setSubmitting(false);
    }
  }

  async function logout() {
    await signOut(user?.session);
    setUser(null);
  }

  if (loading) {
    return <div className="min-h-screen grid place-items-center bg-slate-50 text-sm text-slate-500">Verificando acesso…</div>;
  }

  if (user) return <>{children(user, logout)}</>;

  return (
    <main className="min-h-screen bg-gradient-to-br from-slate-950 via-slate-900 to-blue-950 flex items-center justify-center p-5">
      <section className="w-full max-w-md rounded-3xl border border-white/10 bg-white shadow-2xl overflow-hidden">
        <div className="p-7 sm:p-9">
          <div className="h-12 w-12 rounded-2xl bg-gradient-to-br from-blue-600 to-emerald-500 text-white grid place-items-center shadow-lg mb-6">
            <ChartBar size={26} weight="duotone" />
          </div>
          <p className="text-xs font-bold tracking-[0.18em] text-blue-600 uppercase">Acesso seguro</p>
          <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-slate-950">Calculadora de Faturamento</h1>
          <p className="mt-2 text-sm leading-6 text-slate-500">Entre com sua conta para acessar seus dados sincronizados em qualquer computador.</p>

          <form onSubmit={login} className="mt-7 space-y-4">
            <label className="block">
              <span className="text-sm font-semibold text-slate-700">Usuário (e-mail)</span>
              <span className="mt-1.5 flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 focus-within:ring-2 focus-within:ring-blue-500/20 focus-within:border-blue-500">
                <EnvelopeSimple size={18} className="text-slate-400" />
                <input name="email" type="email" autoComplete="username" required className="w-full bg-transparent py-3 outline-none text-sm text-slate-900" placeholder="nome@empresa.com" />
              </span>
            </label>
            <label className="block">
              <span className="text-sm font-semibold text-slate-700">Senha</span>
              <span className="mt-1.5 flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 focus-within:ring-2 focus-within:ring-blue-500/20 focus-within:border-blue-500">
                <LockKey size={18} className="text-slate-400" />
                <input name="password" type="password" autoComplete="current-password" required className="w-full bg-transparent py-3 outline-none text-sm text-slate-900" placeholder="Digite sua senha" />
              </span>
            </label>
            {error && <div className="rounded-xl border border-red-100 bg-red-50 px-3 py-2.5 text-sm text-red-700">{error}</div>}
            <button disabled={submitting} className="w-full rounded-xl bg-slate-950 px-4 py-3 text-sm font-bold text-white hover:bg-blue-700 disabled:opacity-60 transition-colors">
              {submitting ? "Entrando…" : "Entrar no aplicativo"}
            </button>
          </form>
        </div>
        <div className="border-t border-slate-100 bg-slate-50 px-7 py-4 text-center text-xs text-slate-500">Supabase Auth • dados na nuvem • acesso por usuário</div>
      </section>
    </main>
  );
}
