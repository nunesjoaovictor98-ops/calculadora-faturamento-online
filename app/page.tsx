"use client";

import { useEffect, useMemo, useState, useCallback } from "react";
import {
  Trash,
  Plus,
  ChartBar,
  Warning,
  Info,
  TrendUp,
  TrendDown,
  Scales,
  PiggyBank,
  Percent,
  Coins,
  ArrowRight,
  Printer,
  FilePdf,
  Copy,
  PencilSimple,
  CalendarPlus,
  Buildings,
  CaretDown,
  Check,
  X,
} from "@phosphor-icons/react";
import {
  formatBRL,
  formatBRLInput,
  parseBRL,
  parsePercent,
  formatPercent,
} from "@/lib/format";
import { DonutChart, type DonutSlice } from "@/components/DonutChart";
import { AuthGate } from "@/components/AuthGate";
import { ComparativoChart } from "@/components/ComparativoChart";
import {
  type Mes,
  type Despesa,
  type Categoria,
  type Calculo,
  CATEGORIAS,
  calcularMes,
  criarMesPadrao,
  duplicarMes,
  novoId,
  estadoInicial,
  migrarV2,
} from "@/lib/calc";
import { gerarPdfMes, gerarPdfComparativo } from "@/lib/pdf";
import { loadCloudState, saveCloudState, type SupabaseSession } from "@/lib/supabase";

const COLORS = {
  despesas: "oklch(0.55 0.13 235)",
  impostos: "oklch(0.68 0.12 50)",
  lucro: "oklch(0.62 0.16 150)",
  cmv: "oklch(0.60 0.14 285)",
};

const COR_CATEGORIA: Record<Categoria, string> = {
  Fixa: "bg-blue-50 text-blue-700 border-blue-100",
  Variável: "bg-teal-50 text-teal-700 border-teal-100",
  Impostos: "bg-amber-50 text-amber-700 border-amber-100",
  Pessoal: "bg-indigo-50 text-indigo-700 border-indigo-100",
  Aluguel: "bg-cyan-50 text-cyan-700 border-cyan-100",
  Outros: "bg-slate-100 text-slate-600 border-slate-200",
};

type Aba = "mes" | "comparativo";

export default function Page() {
  return (
    <AuthGate>
      {(user, logout) => <Home userId={user.id} displayName={user.name} session={user.session} logout={logout} />}
    </AuthGate>
  );
}

function Home({ userId, displayName, session, logout }: { userId: string; displayName: string; session: SupabaseSession; logout: () => Promise<void> }) {
  const [empresa, setEmpresa] = useState("");
  const [meses, setMeses] = useState<Mes[]>([]);
  const [ativoId, setAtivoId] = useState("");
  const [aba, setAba] = useState<Aba>("mes");
  const [hydrated, setHydrated] = useState(false);

  const [syncStatus, setSyncStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");

  // ---- Hidratação da nuvem ----
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        let estado = await loadCloudState<ReturnType<typeof estadoInicial>>(session);
        if (!estado) estado = migrarV2();
        if (!estado) estado = estadoInicial();
        if (cancelled) return;
        setEmpresa(estado.empresa);
        setMeses(estado.meses);
        setAtivoId(estado.ativoId);
      } catch {
        if (cancelled) return;
        const estado = estadoInicial();
        setEmpresa(estado.empresa);
        setMeses(estado.meses);
        setAtivoId(estado.ativoId);
        setSyncStatus("error");
      } finally {
        if (!cancelled) setHydrated(true);
      }
    })();
    return () => { cancelled = true; };
  }, [session, userId]);

  // ---- Persistência sincronizada (debounce) ----
  useEffect(() => {
    if (!hydrated) return;
    setSyncStatus("saving");
    const timer = window.setTimeout(() => {
      saveCloudState(session, { empresa, meses, ativoId })
        .then(() => setSyncStatus("saved"))
        .catch(() => setSyncStatus("error"));
    }, 600);
    return () => window.clearTimeout(timer);
  }, [empresa, meses, ativoId, hydrated, session]);

  const ativo = useMemo(
    () => meses.find((m) => m.id === ativoId) ?? meses[0],
    [meses, ativoId]
  );

  // ---- Atualizações do mês ativo ----
  const atualizarMes = useCallback(
    (id: string, patch: Partial<Mes>) => {
      setMeses((prev) =>
        prev.map((m) => (m.id === id ? { ...m, ...patch } : m))
      );
    },
    []
  );

  const atualizarDespesa = useCallback(
    (mesId: string, despesaId: string, campo: keyof Despesa, value: string) => {
      setMeses((prev) =>
        prev.map((m) => {
          if (m.id !== mesId) return m;
          return {
            ...m,
            despesas: m.despesas.map((d) => {
              if (d.id !== despesaId) return d;
              if (campo === "valor") return { ...d, valor: parseBRL(value) };
              if (campo === "categoria")
                return { ...d, categoria: value as Categoria };
              return { ...d, [campo]: value };
            }),
          };
        })
      );
    },
    []
  );

  const adicionarDespesa = useCallback(
    (mesId: string, desc: string, cat: Categoria, valor: string) => {
      const descricao = desc.trim();
      const v = parseBRL(valor);
      if (!descricao || v <= 0) return;
      const nova: Despesa = {
        id: novoId(),
        descricao,
        categoria: cat,
        valor: v,
      };
      setMeses((prev) =>
        prev.map((m) =>
          m.id === mesId ? { ...m, despesas: [...m.despesas, nova] } : m
        )
      );
    },
    []
  );

  const removerDespesa = useCallback((mesId: string, despesaId: string) => {
    setMeses((prev) =>
      prev.map((m) =>
        m.id === mesId
          ? { ...m, despesas: m.despesas.filter((d) => d.id !== despesaId) }
          : m
      )
    );
  }, []);

  // ---- Gerenciamento de meses ----
  const adicionarMes = useCallback(() => {
    const label = promptNovoLabel(meses);
    if (!label) return;
    const novo = criarMesPadrao(label, false);
    setMeses((prev) => [...prev, novo]);
    setAtivoId(novo.id);
    setAba("mes");
  }, [meses]);

  const renomearMes = useCallback(
    (id: string) => {
      const atual = meses.find((m) => m.id === id);
      if (!atual) return;
      const label = window.prompt("Novo nome do mês:", atual.label);
      if (!label || !label.trim()) return;
      atualizarMes(id, { label: label.trim() });
    },
    [meses, atualizarMes]
  );

  const duplicarMesAtivo = useCallback(() => {
    if (!ativo) return;
    const label = window.prompt(
      "Nome do mês duplicado:",
      `${ativo.label} (cópia)`
    );
    if (!label || !label.trim()) return;
    const copia = duplicarMes(ativo, label.trim());
    setMeses((prev) => [...prev, copia]);
    setAtivoId(copia.id);
  }, [ativo]);

  const excluirMes = useCallback(
    (id: string) => {
      if (meses.length <= 1) {
        window.alert("É necessário manter pelo menos um mês.");
        return;
      }
      if (!window.confirm("Deseja excluir este mês? Esta ação não pode ser desfeita.")) return;
      setMeses((prev) => {
        const filtrados = prev.filter((m) => m.id !== id);
        if (id === ativoId) setAtivoId(filtrados[0].id);
        return filtrados;
      });
    },
    [meses, ativoId]
  );

  // ---- PDF ----
  const exportarPdfMes = useCallback(() => {
    if (!ativo) return;
    gerarPdfMes(empresa, ativo);
  }, [ativo, empresa]);

  const exportarPdfComparativo = useCallback(() => {
    if (meses.length === 0) return;
    gerarPdfComparativo(empresa, meses);
  }, [empresa, meses]);

  if (!hydrated || !ativo) {
    return (
      <div className="min-h-screen flex items-center justify-center text-slate-400 text-sm">
        Carregando…
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-emerald-50/40 text-slate-800">
      {/* Cabeçalho */}
      <header className="border-b border-slate-200/70 bg-white/80 backdrop-blur-sm sticky top-0 z-20 print:hidden">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-blue-600 to-emerald-500 flex items-center justify-center text-white shadow-sm">
              <ChartBar size={22} weight="duotone" />
            </div>
            <div>
              <h1 className="text-base sm:text-lg font-bold tracking-tight text-slate-900 leading-tight">
                Calculadora de Faturamento Necessário
              </h1>
              <p className="text-xs text-slate-500 hidden sm:block">
                Planeje o faturamento da sua empresa mês a mês
              </p>
              <p className="text-[11px] mt-0.5 print:hidden text-slate-400">
                {syncStatus === "saving" ? "Salvando na nuvem…" : syncStatus === "saved" ? "Dados sincronizados" : syncStatus === "error" ? "Falha na sincronização" : ""}
              </p>
            </div>
          </div>

          {/* Abas */}
          <nav className="hidden md:flex items-center gap-1 bg-slate-100 rounded-lg p-1">
            <button
              onClick={() => setAba("mes")}
              className={`px-3 py-1.5 text-sm font-medium rounded-md transition-colors ${
                aba === "mes"
                  ? "bg-white text-slate-900 shadow-sm"
                  : "text-slate-500 hover:text-slate-700"
              }`}
            >
              Mês Atual
            </button>
            <button
              onClick={() => setAba("comparativo")}
              className={`px-3 py-1.5 text-sm font-medium rounded-md transition-colors ${
                aba === "comparativo"
                  ? "bg-white text-slate-900 shadow-sm"
                  : "text-slate-500 hover:text-slate-700"
              }`}
            >
              Comparativo
            </button>
          </nav>

          <div className="flex items-center gap-2">
            <div className="hidden lg:block text-right mr-1">
              <div className="text-xs font-semibold text-slate-700">{displayName}</div>
              <button onClick={() => void logout()} className="text-[11px] text-slate-500 hover:text-red-600">Sair da conta</button>
            </div>
            <button
              onClick={() =>
                aba === "mes" ? exportarPdfMes() : exportarPdfComparativo()
              }
              className="inline-flex items-center gap-1.5 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 px-3 py-2 rounded-lg transition-colors shadow-sm"
            >
              <FilePdf size={16} weight="fill" />
              <span className="hidden sm:inline">
                {aba === "mes" ? "Exportar PDF" : "Exportar Comparativo"}
              </span>
              <span className="sm:hidden">PDF</span>
            </button>
          </div>
        </div>

        {/* Abas mobile */}
        <div className="md:hidden border-t border-slate-100 px-4 py-2 flex gap-1">
          <button
            onClick={() => setAba("mes")}
            className={`flex-1 px-3 py-1.5 text-sm font-medium rounded-md ${
              aba === "mes" ? "bg-slate-900 text-white" : "text-slate-500 bg-slate-100"
            }`}
          >
            Mês Atual
          </button>
          <button
            onClick={() => setAba("comparativo")}
            className={`flex-1 px-3 py-1.5 text-sm font-medium rounded-md ${
              aba === "comparativo" ? "bg-slate-900 text-white" : "text-slate-500 bg-slate-100"
            }`}
          >
            Comparativo
          </button>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
        {/* Nome da empresa */}
        <EmpresaField empresa={empresa} setEmpresa={setEmpresa} />

        {aba === "mes" ? (
          <MesAtualView
            meses={meses}
            ativo={ativo}
            ativoId={ativoId}
            setAtivoId={setAtivoId}
            adicionarMes={adicionarMes}
            renomearMes={renomearMes}
            duplicarMesAtivo={duplicarMesAtivo}
            excluirMes={excluirMes}
            atualizarMes={atualizarMes}
            atualizarDespesa={atualizarDespesa}
            adicionarDespesa={adicionarDespesa}
            removerDespesa={removerDespesa}
          />
        ) : (
          <ComparativoView meses={meses} />
        )}
      </main>

      <footer className="border-t border-slate-200/70 mt-8 print:hidden">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 text-center text-xs text-slate-500">
          Ferramenta de apoio à gestão financeira. Os resultados são estimativas e não
          substituem a orientação de um contador ou consultor financeiro.
        </div>
      </footer>
    </div>
  );
}

/* ---------------- Helpers ---------------- */

function promptNovoLabel(meses: Mes[]): string | null {
  const sugestao = proximoMesLabel(meses);
  const label = window.prompt("Nome do novo mês (ex.: Janeiro 2026):", sugestao);
  if (!label || !label.trim()) return null;
  return label.trim();
}

function proximoMesLabel(meses: Mes[]): string {
  const nomes = [
    "Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho",
    "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro",
  ];
  // tenta inferir o último mês usado
  const ultimo = meses[meses.length - 1]?.label ?? "";
  const match = ultimo.match(/(Janeiro|Fevereiro|Março|Abril|Maio|Junho|Julho|Agosto|Setembro|Outubro|Novembro|Dezembro)\s*(\d{4})?/i);
  if (match) {
    const idx = nomes.findIndex(
      (n) => n.toLowerCase() === match[1].toLowerCase()
    );
    if (idx >= 0) {
      const ano = match[2] ? parseInt(match[2], 10) : new Date().getFullYear();
      if (idx === 11) return `Janeiro ${ano + 1}`;
      return `${nomes[idx + 1]} ${ano}`;
    }
  }
  return `${nomes[new Date().getMonth()]} ${new Date().getFullYear()}`;
}

/* ---------------- Empresa ---------------- */

function EmpresaField({
  empresa,
  setEmpresa,
}: {
  empresa: string;
  setEmpresa: (v: string) => void;
}) {
  const [editando, setEditando] = useState(false);
  const [rascunho, setRascunho] = useState(empresa);

  useEffect(() => {
    setRascunho(empresa);
  }, [empresa]);

  function salvar() {
    setEmpresa(rascunho.trim());
    setEditando(false);
  }

  return (
    <div className="rounded-2xl border border-slate-200 bg-white shadow-sm p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-4">
      <div className="flex items-center gap-2 shrink-0">
        <div className="h-9 w-9 rounded-lg bg-slate-900 text-white flex items-center justify-center">
          <Buildings size={18} weight="duotone" />
        </div>
        <span className="text-sm font-medium text-slate-500 uppercase tracking-wide">
          Empresa
        </span>
      </div>
      {editando ? (
        <div className="flex items-center gap-2 flex-1">
          <input
            type="text"
            value={rascunho}
            onChange={(e) => setRascunho(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") salvar();
              if (e.key === "Escape") {
                setRascunho(empresa);
                setEditando(false);
              }
            }}
            placeholder="Nome da empresa (aparece no relatório PDF)"
            autoFocus
            className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-500"
          />
          <button
            onClick={salvar}
            className="inline-flex items-center justify-center h-9 w-9 rounded-lg bg-emerald-600 text-white hover:bg-emerald-700"
            aria-label="Salvar"
          >
            <Check size={16} weight="bold" />
          </button>
          <button
            onClick={() => {
              setRascunho(empresa);
              setEditando(false);
            }}
            className="inline-flex items-center justify-center h-9 w-9 rounded-lg bg-slate-100 text-slate-500 hover:bg-slate-200"
            aria-label="Cancelar"
          >
            <X size={16} weight="bold" />
          </button>
        </div>
      ) : (
        <div className="flex items-center gap-2 flex-1 min-w-0">
          <span className="text-base font-semibold text-slate-900 truncate">
            {empresa || "Empresa não informada"}
          </span>
          <button
            onClick={() => setEditando(true)}
            className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-slate-800 px-2 py-1 rounded-md hover:bg-slate-100"
          >
            <PencilSimple size={14} /> Editar
          </button>
        </div>
      )}
    </div>
  );
}

/* ---------------- Seletor de meses ---------------- */

function SeletorMeses(props: {
  meses: Mes[];
  ativoId: string;
  setAtivoId: (id: string) => void;
  adicionarMes: () => void;
  renomearMes: (id: string) => void;
  duplicarMesAtivo: () => void;
  excluirMes: (id: string) => void;
}) {
  const { meses, ativoId, setAtivoId, adicionarMes, renomearMes, duplicarMesAtivo, excluirMes } = props;
  const [aberto, setAberto] = useState(false);
  const ativo = meses.find((m) => m.id === ativoId) ?? meses[0];

  return (
    <div className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
      <div className="p-4 sm:p-5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <div className="h-8 w-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
            <CalendarPlus size={18} weight="duotone" />
          </div>
          <h2 className="text-base font-bold text-slate-900">Mês de referência</h2>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={duplicarMesAtivo}
            className="inline-flex items-center gap-1.5 text-sm text-slate-600 hover:text-slate-900 px-3 py-2 rounded-lg hover:bg-slate-100 transition-colors"
          >
            <Copy size={16} /> Duplicar
          </button>
          <button
            onClick={adicionarMes}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-white bg-slate-900 hover:bg-slate-800 px-3 py-2 rounded-lg transition-colors"
          >
            <Plus size={16} weight="bold" /> Novo mês
          </button>
        </div>
      </div>

      {/* Dropdown mobile */}
      <div className="md:hidden p-3 border-b border-slate-100 relative">
        <button
          onClick={() => setAberto((v) => !v)}
          className="w-full flex items-center justify-between rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-800"
        >
          <span>{ativo.label}</span>
          <CaretDown size={16} />
        </button>
        {aberto && (
          <div className="absolute left-3 right-3 mt-1 z-10 rounded-lg border border-slate-200 bg-white shadow-lg max-h-72 overflow-auto">
            {meses.map((m) => (
              <button
                key={m.id}
                onClick={() => {
                  setAtivoId(m.id);
                  setAberto(false);
                }}
                className={`w-full text-left px-3 py-2 text-sm hover:bg-slate-50 ${
                  m.id === ativoId ? "bg-blue-50 text-blue-700 font-medium" : ""
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Tabs desktop */}
      <div className="hidden md:flex items-center gap-1 p-3 overflow-x-auto">
        {meses.map((m) => (
          <div
            key={m.id}
            className={`group flex items-center gap-1 rounded-lg border px-3 py-2 text-sm transition-colors cursor-pointer ${
              m.id === ativoId
                ? "border-blue-500 bg-blue-50 text-blue-700 font-semibold"
                : "border-slate-200 bg-white text-slate-600 hover:border-slate-300"
            }`}
            onClick={() => setAtivoId(m.id)}
          >
            <span>{m.label}</span>
            <span className="flex items-center opacity-0 group-hover:opacity-100 transition-opacity">
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  renomearMes(m.id);
                }}
                className="p-0.5 text-slate-400 hover:text-slate-700"
                aria-label="Renomear"
              >
                <PencilSimple size={13} />
              </button>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  excluirMes(m.id);
                }}
                className="p-0.5 text-slate-400 hover:text-red-500"
                aria-label="Excluir"
              >
                <Trash size={13} />
              </button>
            </span>
          </div>
        ))}
      </div>

      {/* Ações mobile para o mês ativo */}
      <div className="md:hidden flex items-center gap-2 px-3 pb-3">
        <button
          onClick={() => renomearMes(ativo.id)}
          className="inline-flex items-center gap-1 text-xs text-slate-600 px-2 py-1 rounded-md hover:bg-slate-100"
        >
          <PencilSimple size={13} /> Renomear
        </button>
        <button
          onClick={() => excluirMes(ativo.id)}
          className="inline-flex items-center gap-1 text-xs text-red-600 px-2 py-1 rounded-md hover:bg-red-50"
        >
          <Trash size={13} /> Excluir
        </button>
      </div>
    </div>
  );
}

/* ---------------- View: Mês Atual ---------------- */

function MesAtualView(props: {
  meses: Mes[];
  ativo: Mes;
  ativoId: string;
  setAtivoId: (id: string) => void;
  adicionarMes: () => void;
  renomearMes: (id: string) => void;
  duplicarMesAtivo: () => void;
  excluirMes: (id: string) => void;
  atualizarMes: (id: string, patch: Partial<Mes>) => void;
  atualizarDespesa: (mesId: string, despesaId: string, campo: keyof Despesa, value: string) => void;
  adicionarDespesa: (mesId: string, desc: string, cat: Categoria, valor: string) => void;
  removerDespesa: (mesId: string, despesaId: string) => void;
}) {
  const {
    meses, ativo, ativoId, setAtivoId, adicionarMes, renomearMes, duplicarMesAtivo, excluirMes,
    atualizarMes, atualizarDespesa, adicionarDespesa, removerDespesa,
  } = props;

  const calculo = useMemo(() => calcularMes(ativo), [ativo]);

  const donutSlices: DonutSlice[] = useMemo(() => {
    return [
      { label: "Despesas", value: calculo.totalDespesas, color: COLORS.despesas },
      { label: "Impostos", value: calculo.impostosRS, color: COLORS.impostos },
      { label: "CMV", value: calculo.cmvRS, color: COLORS.cmv },
      { label: "Lucro", value: Math.max(0, calculo.lucroProjetado), color: COLORS.lucro },
    ];
  }, [calculo]);

  return (
    <>
      <SeletorMeses
        meses={meses}
        ativoId={ativoId}
        setAtivoId={setAtivoId}
        adicionarMes={adicionarMes}
        renomearMes={renomearMes}
        duplicarMesAtivo={duplicarMesAtivo}
        excluirMes={excluirMes}
      />

      <ResultadoHero calculo={calculo} mes={ativo} />

      {calculo.inviavel && (
        <AvisoInviavel
          titulo="Cenário impossível"
          texto={`A soma de impostos sobre faturamento (${formatPercent(
            ativo.impostos
          )}), CMV (${formatPercent(ativo.cmv ?? 0)}) e margem de lucro desejada (${formatPercent(
            ativo.margemLucro
          )}) é igual ou superior a 100%. Não existe faturamento que cubra as despesas nessas condições. Reduza um dos percentuais para tornar o cálculo viável.`}
        />
      )}

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
        <section className="lg:col-span-3 space-y-6">
          <DespesasCard
            mes={ativo}
            totalDespesas={calculo.totalDespesas}
            atualizarDespesa={(id, campo, value) =>
              atualizarDespesa(ativo.id, id, campo, value)
            }
            adicionarDespesa={(desc, cat, valor) =>
              adicionarDespesa(ativo.id, desc, cat, valor)
            }
            removerDespesa={(id) => removerDespesa(ativo.id, id)}
          />
        </section>
        <section className="lg:col-span-2 space-y-6">
          <ConfigCard mes={ativo} atualizarMes={atualizarMes} />
        </section>
      </div>

      <Dashboard calculo={calculo} mes={ativo} />

      <ResumoVisual donutSlices={donutSlices} calculo={calculo} mes={ativo} />

      <NotaExplicativa />
    </>
  );
}

/* ---------------- View: Comparativo ---------------- */

function ComparativoView({ meses }: { meses: Mes[] }) {
  const dados = useMemo(
    () => meses.map((m) => ({ mes: m, calc: calcularMes(m) })),
    [meses]
  );

  function variacao(atual: number, anterior: number): number | null {
    if (!anterior || anterior === 0) return null;
    return ((atual - anterior) / Math.abs(anterior)) * 100;
  }

  const primeiro = dados[0];
  const ultimo = dados[dados.length - 1];

  return (
    <div className="space-y-6">
      {/* Gráfico */}
      <div className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
        <div className="p-5 sm:p-6 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <div className="h-8 w-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
              <ChartBar size={18} weight="duotone" />
            </div>
            <h2 className="text-lg font-bold text-slate-900">
              Faturamento vs Despesas por mês
            </h2>
          </div>
          <p className="text-sm text-slate-500 mt-1">
            Comparativo visual do faturamento necessário e do total de despesas em cada mês.
          </p>
        </div>
        <div className="p-5 sm:p-6">
          {dados.length > 0 ? (
            <ComparativoChart
              bars={dados.map((d) => ({
                label: d.mes.label,
                despesas: d.calc.totalDespesas,
                faturamento: d.calc.faturamentoComLucro,
              }))}
            />
          ) : (
            <p className="text-sm text-slate-400 text-center py-8">
              Nenhum mês cadastrado.
            </p>
          )}
        </div>
      </div>

      {/* Tabela comparativa */}
      <div className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
        <div className="p-5 sm:p-6 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <div className="h-8 w-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <Scales size={18} weight="duotone" />
            </div>
            <h2 className="text-lg font-bold text-slate-900">
              Tabela comparativa
            </h2>
          </div>
          <p className="text-sm text-slate-500 mt-1">
            Indicadores de cada mês lado a lado, com a variação percentual entre meses consecutivos.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs font-medium text-slate-500 uppercase tracking-wide border-b border-slate-100 bg-slate-50/50">
                <th className="px-4 py-3 sticky left-0 bg-slate-50/95 backdrop-blur-sm">Indicador</th>
                {dados.map((d) => (
                  <th key={d.mes.id} className="px-4 py-3 text-right whitespace-nowrap">
                    {d.mes.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-50">
              <ComparativoLinha
                label="Total de Despesas"
                valores={dados.map((d) => d.calc.totalDespesas)}
                variacao={variacao}
              />
              <ComparativoLinha
                label="Faturamento Necessário"
                valores={dados.map((d) => d.calc.faturamentoComLucro)}
                variacao={variacao}
              />
              <ComparativoLinha
                label="Ponto de Equilíbrio"
                valores={dados.map((d) => d.calc.faturamentoMinimo)}
                variacao={variacao}
              />
              <ComparativoLinha
                label="Lucro Projetado"
                valores={dados.map((d) => d.calc.lucroProjetado)}
                variacao={variacao}
              />
              <ComparativoLinha
                label="Margem de Lucro %"
                valores={dados.map((d) => d.mes.margemLucro)}
                variacao={variacao}
                sufixo="%"
              />
              <ComparativoLinha
                label="CMV %"
                valores={dados.map((d) => d.mes.cmv ?? 0)}
                variacao={variacao}
                sufixo="%"
              />
              <ComparativoLinha
                label="CMV R$"
                valores={dados.map((d) => d.calc.cmvRS)}
                variacao={variacao}
              />
              <ComparativoLinha
                label="Margem Líquida Final %"
                valores={dados.map((d) => d.calc.margemLiquida)}
                variacao={variacao}
                sufixo="%"
              />
              <ComparativoLinha
                label="Impostos s/ Faturamento %"
                valores={dados.map((d) => d.mes.impostos)}
                variacao={variacao}
                sufixo="%"
              />
            </tbody>
          </table>
        </div>
      </div>

      {/* Variação mês a mês */}
      <div className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
        <div className="p-5 sm:p-6 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <div className="h-8 w-8 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center">
              <TrendUp size={18} weight="duotone" />
            </div>
            <h2 className="text-lg font-bold text-slate-900">
              Variação percentual (mês a mês)
            </h2>
          </div>
          <p className="text-sm text-slate-500 mt-1">
            Aumento em verde (↑), redução em vermelho (↓).
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs font-medium text-slate-500 uppercase tracking-wide border-b border-slate-100 bg-slate-50/50">
                <th className="px-4 py-3 sticky left-0 bg-slate-50/95 backdrop-blur-sm">Indicador</th>
                {dados.slice(1).map((d, i) => (
                  <th key={d.mes.id} className="px-4 py-3 text-right whitespace-nowrap">
                    {dados[i].mes.label} → {d.mes.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-50">
              <VariacaoLinha
                label="Despesas"
                valores={dados.map((d) => d.calc.totalDespesas)}
                variacao={variacao}
              />
              <VariacaoLinha
                label="Faturamento"
                valores={dados.map((d) => d.calc.faturamentoComLucro)}
                variacao={variacao}
              />
              <VariacaoLinha
                label="Lucro"
                valores={dados.map((d) => d.calc.lucroProjetado)}
                variacao={variacao}
              />
            </tbody>
          </table>
        </div>
      </div>

      {/* Resumo primeiro vs último */}
      {dados.length >= 2 && (
        <div className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
          <div className="p-5 sm:p-6 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <div className="h-8 w-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
                <ArrowRight size={18} weight="duotone" />
              </div>
              <h2 className="text-lg font-bold text-slate-900">
                Resumo do período: {primeiro.mes.label} → {ultimo.mes.label}
              </h2>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs font-medium text-slate-500 uppercase tracking-wide border-b border-slate-100 bg-slate-50/50">
                  <th className="px-4 py-3">Indicador</th>
                  <th className="px-4 py-3 text-right">{primeiro.mes.label}</th>
                  <th className="px-4 py-3 text-right">{ultimo.mes.label}</th>
                  <th className="px-4 py-3 text-right">Variação total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                <ResumoLinha
                  label="Despesas"
                  a={primeiro.calc.totalDespesas}
                  b={ultimo.calc.totalDespesas}
                  variacao={variacao}
                />
                <ResumoLinha
                  label="Faturamento"
                  a={primeiro.calc.faturamentoComLucro}
                  b={ultimo.calc.faturamentoComLucro}
                  variacao={variacao}
                />
                <ResumoLinha
                  label="Lucro"
                  a={primeiro.calc.lucroProjetado}
                  b={ultimo.calc.lucroProjetado}
                  variacao={variacao}
                />
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

function ComparativoLinha({
  label,
  valores,
  variacao,
  sufixo,
}: {
  label: string;
  valores: number[];
  variacao: (a: number, b: number) => number | null;
  sufixo?: string;
}) {
  return (
    <tr className="hover:bg-slate-50/60">
      <td className="px-4 py-3 font-medium text-slate-700 sticky left-0 bg-white">{label}</td>
      {valores.map((v, i) => {
        const fmt = sufixo === "%" ? formatPercent(v) : formatBRL(v);
        const varPct = i > 0 ? variacao(v, valores[i - 1]) : null;
        return (
          <td key={i} className="px-4 py-3 text-right tabular-nums">
            <div className="font-medium text-slate-800">{fmt}</div>
            {varPct !== null && (
              <div
                className={`text-xs mt-0.5 inline-flex items-center gap-0.5 ${
                  varPct >= 0 ? "text-emerald-600" : "text-red-500"
                }`}
              >
                {varPct >= 0 ? <TrendUp size={12} /> : <TrendDown size={12} />}
                {formatPercent(Math.abs(varPct))}
              </div>
            )}
          </td>
        );
      })}
    </tr>
  );
}

function VariacaoLinha({
  label,
  valores,
  variacao,
}: {
  label: string;
  valores: number[];
  variacao: (a: number, b: number) => number | null;
}) {
  return (
    <tr className="hover:bg-slate-50/60">
      <td className="px-4 py-3 font-medium text-slate-700 sticky left-0 bg-white">{label}</td>
      {valores.slice(1).map((v, i) => {
        const varPct = variacao(v, valores[i]);
        return (
          <td key={i} className="px-4 py-3 text-right tabular-nums">
            {varPct === null ? (
              <span className="text-slate-400">—</span>
            ) : (
              <span
                className={`inline-flex items-center gap-1 font-medium ${
                  varPct >= 0 ? "text-emerald-600" : "text-red-500"
                }`}
              >
                {varPct >= 0 ? <TrendUp size={14} /> : <TrendDown size={14} />}
                {formatPercent(Math.abs(varPct))}
              </span>
            )}
          </td>
        );
      })}
    </tr>
  );
}

function ResumoLinha({
  label,
  a,
  b,
  variacao,
}: {
  label: string;
  a: number;
  b: number;
  variacao: (a: number, b: number) => number | null;
}) {
  const varPct = variacao(b, a);
  return (
    <tr className="hover:bg-slate-50/60">
      <td className="px-4 py-3 font-medium text-slate-700">{label}</td>
      <td className="px-4 py-3 text-right tabular-nums text-slate-700">{formatBRL(a)}</td>
      <td className="px-4 py-3 text-right tabular-nums text-slate-700">{formatBRL(b)}</td>
      <td className="px-4 py-3 text-right tabular-nums">
        {varPct === null ? (
          <span className="text-slate-400">—</span>
        ) : (
          <span
            className={`inline-flex items-center gap-1 font-semibold ${
              varPct >= 0 ? "text-emerald-600" : "text-red-500"
            }`}
          >
            {varPct >= 0 ? <TrendUp size={14} /> : <TrendDown size={14} />}
            {formatPercent(Math.abs(varPct))}
          </span>
        )}
      </td>
    </tr>
  );
}

/* ---------------- Subcomponentes (adaptados) ---------------- */

function ResultadoHero({ calculo, mes }: { calculo: Calculo; mes: Mes }) {
  const temLucro = mes.margemLucro > 0 && !calculo.inviavel;
  return (
    <section className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden print:shadow-none">
      <div className="grid grid-cols-1 md:grid-cols-3">
        <div className="md:col-span-2 p-6 sm:p-8 bg-gradient-to-br from-blue-600 to-emerald-600 text-white relative overflow-hidden">
          <div className="absolute -right-8 -top-8 h-40 w-40 rounded-full bg-white/10 blur-2xl" />
          <div className="absolute -right-4 bottom-0 h-32 w-32 rounded-full bg-white/10 blur-2xl" />
          <div className="relative">
            <div className="flex items-center gap-2 text-white/80 text-sm font-medium">
              <TrendUp size={18} weight="duotone" />
              {temLucro
                ? "Faturamento com margem de lucro"
                : "Faturamento mínimo necessário"}
            </div>
            <div className="mt-3 text-4xl sm:text-5xl font-extrabold tracking-tight tabular-nums break-words">
              {formatBRL(temLucro ? calculo.faturamentoComLucro : calculo.faturamentoMinimo)}
            </div>
            <p className="mt-3 text-white/85 text-sm max-w-md leading-relaxed">
              {temLucro
                ? `Este é o faturamento mensal necessário para pagar o CMV, impostos, todas as despesas e obter ${formatPercent(
                    mes.margemLucro
                  )} de margem líquida final sobre as vendas.`
                : "Este é o faturamento mensal mínimo para cobrir todas as despesas, sem lucro e sem prejuízo."}
            </p>
          </div>
        </div>

        <div className="p-6 sm:p-8 flex flex-col justify-center gap-4 bg-white">
          <div>
            <div className="flex items-center gap-2 text-xs font-medium text-slate-500 uppercase tracking-wide">
              <Scales size={16} weight="duotone" /> Ponto de equilíbrio
            </div>
            <div className="mt-1 text-2xl font-bold text-slate-900 tabular-nums">
              {formatBRL(calculo.faturamentoMinimo)}
            </div>
            <div className="text-xs text-slate-500 mt-0.5">Faturamento com lucro zero</div>
          </div>
          {temLucro && (
            <div className="pt-4 border-t border-slate-100">
              <div className="flex items-center gap-2 text-xs font-medium text-slate-500 uppercase tracking-wide">
                <PiggyBank size={16} weight="duotone" /> Lucro projetado
              </div>
              <div className="mt-1 text-2xl font-bold text-emerald-600 tabular-nums">
                {formatBRL(calculo.lucroProjetado)}
              </div>
              <div className="text-xs text-slate-500 mt-0.5">
                {formatPercent(mes.margemLucro)} sobre o faturamento
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

function AvisoInviavel({ titulo, texto }: { titulo: string; texto: string }) {
  return (
    <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 flex gap-3 items-start print:hidden">
      <div className="h-9 w-9 rounded-lg bg-amber-200/70 flex items-center justify-center text-amber-700 shrink-0">
        <Warning size={20} weight="duotone" />
      </div>
      <div>
        <div className="font-semibold text-amber-900 text-sm">{titulo}</div>
        <p className="text-sm text-amber-800 mt-0.5 leading-relaxed">{texto}</p>
      </div>
    </div>
  );
}

function DespesasCard(props: {
  mes: Mes;
  totalDespesas: number;
  atualizarDespesa: (id: string, campo: keyof Despesa, value: string) => void;
  adicionarDespesa: (desc: string, cat: Categoria, valor: string) => void;
  removerDespesa: (id: string) => void;
}) {
  const { mes, totalDespesas, atualizarDespesa, adicionarDespesa, removerDespesa } = props;
  const [novaDesc, setNovaDesc] = useState("");
  const [novaCat, setNovaCat] = useState<Categoria>("Fixa");
  const [novoValor, setNovoValor] = useState("");

  function adicionar() {
    adicionarDespesa(novaDesc, novaCat, novoValor);
    setNovaDesc("");
    setNovoValor("");
  }

  return (
    <div className="rounded-2xl border border-slate-200 bg-white shadow-sm print:shadow-none">
      <div className="p-5 sm:p-6 border-b border-slate-100">
        <div className="flex items-center gap-2">
          <div className="h-8 w-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
            <ChartBar size={18} weight="duotone" />
          </div>
          <h2 className="text-lg font-bold text-slate-900">Despesas — {mes.label}</h2>
        </div>
        <p className="text-sm text-slate-500 mt-1">
          Cadastre todas as despesas fixas e variáveis da sua empresa, em reais (R$).
        </p>
      </div>

      <div className="p-5 sm:p-6 bg-slate-50/60 border-b border-slate-100">
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
          <div className="sm:col-span-4">
            <label className="block text-xs font-medium text-slate-600 mb-1">Descrição</label>
            <input
              type="text"
              value={novaDesc}
              onChange={(e) => setNovaDesc(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") adicionar(); }}
              placeholder="Ex.: Contador, Software, Logística..."
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-500"
            />
          </div>
          <div className="sm:col-span-3">
            <label className="block text-xs font-medium text-slate-600 mb-1">Categoria</label>
            <select
              value={novaCat}
              onChange={(e) => setNovaCat(e.target.value as Categoria)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-500 h-[38px]"
            >
              {CATEGORIAS.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-3">
            <label className="block text-xs font-medium text-slate-600 mb-1">Valor (R$)</label>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-slate-400 pointer-events-none">R$</span>
              <input
                type="text"
                inputMode="decimal"
                value={novoValor}
                onChange={(e) => setNovoValor(formatBRLInput(e.target.value))}
                onKeyDown={(e) => { if (e.key === "Enter") adicionar(); }}
                placeholder="0,00"
                className="w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 py-2 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-500"
              />
            </div>
          </div>
          <div className="sm:col-span-2 flex items-end">
            <button
              onClick={adicionar}
              className="w-full inline-flex items-center justify-center gap-1.5 bg-slate-900 hover:bg-slate-800 text-white text-sm font-medium px-3 py-2 rounded-lg transition-colors h-[38px]"
            >
              <Plus size={16} weight="bold" /> Adicionar
            </button>
          </div>
        </div>
      </div>

      <div className="p-5 sm:p-6">
        {mes.despesas.length === 0 ? (
          <div className="text-center py-8 text-sm text-slate-400">
            Nenhuma despesa cadastrada. Adicione sua primeira despesa acima.
          </div>
        ) : (
          <div className="overflow-x-auto -mx-2">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs font-medium text-slate-500 uppercase tracking-wide border-b border-slate-100">
                  <th className="px-2 py-2 font-medium">Descrição</th>
                  <th className="px-2 py-2 font-medium">Categoria</th>
                  <th className="px-2 py-2 font-medium text-right">Valor</th>
                  <th className="px-2 py-2 w-10 print:hidden"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {mes.despesas.map((d) => (
                  <tr key={d.id} className="group hover:bg-slate-50/60">
                    <td className="px-2 py-2.5">
                      <input
                        type="text"
                        value={d.descricao}
                        onChange={(e) => atualizarDespesa(d.id, "descricao", e.target.value)}
                        className="w-full bg-transparent rounded px-1 py-0.5 text-slate-800 focus:outline-none focus:bg-white focus:ring-1 focus:ring-blue-500/40"
                      />
                    </td>
                    <td className="px-2 py-2.5">
                      <select
                        value={d.categoria}
                        onChange={(e) => atualizarDespesa(d.id, "categoria", e.target.value)}
                        className={`text-xs font-medium px-2 py-1 rounded-full border ${COR_CATEGORIA[d.categoria]} focus:outline-none cursor-pointer`}
                      >
                        {CATEGORIAS.map((c) => (
                          <option key={c} value={c}>{c}</option>
                        ))}
                      </select>
                    </td>
                    <td className="px-2 py-2.5 text-right tabular-nums font-medium text-slate-800">
                      {formatBRL(d.valor)}
                    </td>
                    <td className="px-2 py-2.5 text-right print:hidden">
                      <button
                        onClick={() => removerDespesa(d.id)}
                        aria-label="Remover despesa"
                        className="text-slate-300 hover:text-red-500 transition-colors p-1"
                      >
                        <Trash size={16} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-slate-200">
                  <td colSpan={2} className="px-2 py-3 font-semibold text-slate-700">
                    Subtotal de despesas
                  </td>
                  <td className="px-2 py-3 text-right tabular-nums font-bold text-blue-700 text-base">
                    {formatBRL(totalDespesas)}
                  </td>
                  <td className="print:hidden"></td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

function ConfigCard({
  mes,
  atualizarMes,
}: {
  mes: Mes;
  atualizarMes: (id: string, patch: Partial<Mes>) => void;
}) {
  function atualizar(campo: "margemLucro" | "impostos" | "cmv", value: string) {
    const num = parsePercent(value);
    atualizarMes(mes.id, { [campo]: num });
  }

  return (
    <div className="rounded-2xl border border-slate-200 bg-white shadow-sm print:shadow-none">
      <div className="p-5 sm:p-6 border-b border-slate-100">
        <div className="flex items-center gap-2">
          <div className="h-8 w-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
            <Percent size={18} weight="duotone" />
          </div>
          <h2 className="text-lg font-bold text-slate-900">Configurações — {mes.label}</h2>
        </div>
        <p className="text-sm text-slate-500 mt-1">
          Ajuste a margem de lucro desejada, os impostos e o CMV sobre o faturamento deste mês.
        </p>
      </div>

      <div className="p-5 sm:p-6 space-y-5">
        <div>
          <div className="flex items-center gap-1.5 mb-1.5">
            <label className="text-sm font-medium text-slate-700">Margem de lucro desejada</label>
            <Tooltip texto="Percentual de lucro líquido que você deseja obter sobre o faturamento total. Ex.: 20% significa que, a cada R$ 100 faturados, R$ 20 ficam como lucro." />
          </div>
          <div className="relative">
            <input
              type="text"
              inputMode="decimal"
              value={mes.margemLucro ? String(mes.margemLucro).replace(".", ",") : ""}
              onChange={(e) => atualizar("margemLucro", e.target.value)}
              placeholder="20"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 pr-8 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-500/40 focus:border-emerald-500"
            />
            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-sm text-slate-400 pointer-events-none">%</span>
          </div>
          <p className="text-xs text-slate-500 mt-1">Padrão: 20%</p>
        </div>

        <div>
          <div className="flex items-center gap-1.5 mb-1.5">
            <label className="text-sm font-medium text-slate-700">CMV — Custo da Mercadoria Vendida</label>
            <Tooltip texto="Informe o CMV como percentual do faturamento. Ex.: se a mercadoria vendida por R$ 100 custou R$ 45 para a empresa, o CMV é 45%. O sistema também calcula automaticamente o CMV em reais." />
          </div>
          <div className="relative">
            <input
              type="text"
              inputMode="decimal"
              value={(mes.cmv ?? 0) ? String(mes.cmv).replace(".", ",") : ""}
              onChange={(e) => atualizar("cmv", e.target.value)}
              placeholder="0"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 pr-8 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-violet-500/40 focus:border-violet-500"
            />
            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-sm text-slate-400 pointer-events-none">%</span>
          </div>
          <p className="text-xs text-slate-500 mt-1">Custo do produto vendido em relação ao faturamento.</p>
        </div>

        <div>
          <div className="flex items-center gap-1.5 mb-1.5">
            <label className="text-sm font-medium text-slate-700">Impostos sobre faturamento</label>
            <Tooltip texto="Alguns regimes tributários (ex.: Simples Nacional) cobram impostos sobre o faturamento total, e não sobre o lucro. Informe a alíquota efetiva. Se o seu imposto incide sobre o lucro, deixe em 0%." />
          </div>
          <div className="relative">
            <input
              type="text"
              inputMode="decimal"
              value={mes.impostos ? String(mes.impostos).replace(".", ",") : ""}
              onChange={(e) => atualizar("impostos", e.target.value)}
              placeholder="0"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 pr-8 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-amber-500/40 focus:border-amber-500"
            />
            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-sm text-slate-400 pointer-events-none">%</span>
          </div>
          <p className="text-xs text-slate-500 mt-1">Opcional. Padrão: 0%.</p>
        </div>

        <div className="rounded-xl bg-slate-50 border border-slate-100 p-4 space-y-2">
          <div className="text-xs font-semibold text-slate-600 uppercase tracking-wide">Como calculamos</div>
          <FormulaRow label="Faturamento mínimo" formula="Despesas ÷ (1 − impostos% − CMV%)" />
          <FormulaRow label="Faturamento com lucro" formula="Despesas ÷ (1 − impostos% − CMV% − margem%)" />
        </div>
      </div>
    </div>
  );
}

function FormulaRow({ label, formula }: { label: string; formula: string }) {
  return (
    <div className="flex items-start justify-between gap-3 text-xs">
      <span className="text-slate-600">{label}</span>
      <code className="text-slate-700 bg-white border border-slate-200 rounded px-1.5 py-0.5 font-mono text-[11px] text-right">
        {formula}
      </code>
    </div>
  );
}

function Tooltip({ texto }: { texto: string }) {
  return (
    <span className="group relative inline-flex items-center">
      <span className="text-slate-400 hover:text-slate-600 cursor-help">
        <Info size={14} />
      </span>
      <span className="pointer-events-none absolute left-1/2 bottom-full mb-2 z-20 w-56 -translate-x-1/2 rounded-lg bg-slate-900 px-3 py-2 text-xs text-white opacity-0 transition-opacity group-hover:opacity-100 shadow-lg print:hidden">
        {texto}
        <span className="absolute left-1/2 top-full -translate-x-1/2 border-4 border-transparent border-t-slate-900" />
      </span>
    </span>
  );
}

function Dashboard({ calculo, mes }: { calculo: Calculo; mes: Mes }) {
  const cards = [
    {
      label: "Total de despesas mensais",
      value: formatBRL(calculo.totalDespesas),
      icon: <Coins size={18} weight="duotone" />,
      color: "text-blue-600 bg-blue-50",
      ring: "border-blue-100",
    },
    {
      label: "Faturamento mínimo necessário",
      value: formatBRL(calculo.faturamentoMinimo),
      icon: <Scales size={18} weight="duotone" />,
      color: "text-slate-700 bg-slate-100",
      ring: "border-slate-200",
      hint: "Ponto de equilíbrio (lucro zero)",
    },
    {
      label: "Faturamento com margem de lucro",
      value: formatBRL(calculo.faturamentoComLucro),
      icon: <TrendUp size={18} weight="duotone" />,
      color: "text-emerald-600 bg-emerald-50",
      ring: "border-emerald-100",
      hint: `Meta para ${formatPercent(mes.margemLucro)} de lucro`,
    },
    {
      label: "CMV projetado",
      value: formatBRL(calculo.cmvRS),
      icon: <Coins size={18} weight="duotone" />,
      color: "text-violet-600 bg-violet-50",
      ring: "border-violet-100",
      hint: `${formatPercent(mes.cmv ?? 0)} do faturamento`,
    },
    {
      label: "Lucro líquido projetado",
      value: formatBRL(calculo.lucroProjetado),
      icon: <PiggyBank size={18} weight="duotone" />,
      color: "text-emerald-600 bg-emerald-50",
      ring: "border-emerald-100",
      hint: `${formatPercent(calculo.margemLiquida)} líquido após CMV, impostos e despesas`,
    },
    {
      label: "Margem bruta após CMV",
      value: formatPercent(calculo.margemBruta),
      icon: <Percent size={18} weight="duotone" />,
      color: "text-violet-600 bg-violet-50",
      ring: "border-violet-100",
      hint: "Faturamento restante depois do custo da mercadoria",
    },
    {
      label: "Margem líquida final",
      value: formatPercent(calculo.margemLiquida),
      icon: <PiggyBank size={18} weight="duotone" />,
      color: "text-emerald-600 bg-emerald-50",
      ring: "border-emerald-100",
      hint: "Depois de CMV + impostos + todas as despesas",
    },
  ];

  return (
    <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
      {cards.map((c, i) => (
        <div key={i} className={`rounded-2xl border ${c.ring} bg-white p-5 shadow-sm print:shadow-none`}>
          <div className="flex items-center gap-2">
            <div className={`h-8 w-8 rounded-lg flex items-center justify-center ${c.color}`}>{c.icon}</div>
            <span className="text-xs font-medium text-slate-500 uppercase tracking-wide leading-tight">{c.label}</span>
          </div>
          <div className="mt-3 text-2xl font-bold text-slate-900 tabular-nums break-words">{c.value}</div>
          {c.hint && <div className="text-xs text-slate-500 mt-1">{c.hint}</div>}
        </div>
      ))}
    </section>
  );
}

function ResumoVisual({
  donutSlices,
  calculo,
  mes,
}: {
  donutSlices: DonutSlice[];
  calculo: Calculo;
  mes: Mes;
}) {
  const faturamento = calculo.faturamentoComLucro || calculo.faturamentoMinimo;
  return (
    <section className="rounded-2xl border border-slate-200 bg-white shadow-sm print:shadow-none overflow-hidden">
      <div className="p-5 sm:p-6 border-b border-slate-100">
        <div className="flex items-center gap-2">
          <div className="h-8 w-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
            <ChartBar size={18} weight="duotone" />
          </div>
          <h2 className="text-lg font-bold text-slate-900">Composição do Faturamento — {mes.label}</h2>
        </div>
        <p className="text-sm text-slate-500 mt-1">
          Como o faturamento de {formatBRL(faturamento)} se divide entre CMV, despesas, impostos e lucro líquido.
        </p>
      </div>

      <div className="p-5 sm:p-6 grid grid-cols-1 md:grid-cols-2 gap-8 items-center">
        <div className="flex justify-center">
          <DonutChart slices={donutSlices} centerLabel="Faturamento" centerValue={formatBRL(faturamento)} size={240} />
        </div>
        <div className="space-y-3">
          <ComposicaoLinha cor={COLORS.despesas} label="Despesas" valor={calculo.totalDespesas} total={faturamento} />
          <ComposicaoLinha cor={COLORS.cmv} label={`CMV (${formatPercent(mes.cmv ?? 0)})`} valor={calculo.cmvRS} total={faturamento} />
          <ComposicaoLinha cor={COLORS.impostos} label={`Impostos (${formatPercent(mes.impostos)})`} valor={calculo.impostosRS} total={faturamento} />
          <ComposicaoLinha cor={COLORS.lucro} label={`Lucro (${formatPercent(mes.margemLucro)})`} valor={Math.max(0, calculo.lucroProjetado)} total={faturamento} />
          <div className="pt-4 border-t border-slate-100 flex items-center justify-between">
            <span className="text-sm font-semibold text-slate-700">Faturamento total</span>
            <span className="text-lg font-bold text-slate-900 tabular-nums">{formatBRL(faturamento)}</span>
          </div>
          <div className="flex items-center gap-2 text-xs text-slate-500 pt-1">
            <ArrowRight size={14} />
            <span>CMV + Despesas + Impostos + Lucro líquido = Faturamento necessário</span>
          </div>
        </div>
      </div>
    </section>
  );
}

function ComposicaoLinha({
  cor,
  label,
  valor,
  total,
}: {
  cor: string;
  label: string;
  valor: number;
  total: number;
}) {
  const pct = total > 0 ? (Math.max(0, valor) / total) * 100 : 0;
  return (
    <div>
      <div className="flex items-center justify-between text-sm">
        <span className="flex items-center gap-2 text-slate-600">
          <span className="h-3 w-3 rounded-sm" style={{ backgroundColor: cor }} />
          {label}
        </span>
        <span className="font-medium text-slate-800 tabular-nums">
          {formatBRL(valor)}{" "}
          <span className="text-slate-400 font-normal">
            ({pct.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%)
          </span>
        </span>
      </div>
      <div className="mt-1.5 h-2 rounded-full bg-slate-100 overflow-hidden">
        <div className="h-full rounded-full transition-all duration-500" style={{ width: `${pct}%`, backgroundColor: cor }} />
      </div>
    </div>
  );
}

function NotaExplicativa() {
  return (
    <section className="rounded-2xl border border-slate-200 bg-slate-50/60 p-5 sm:p-6 print:shadow-none">
      <h3 className="text-sm font-bold text-slate-700 flex items-center gap-1.5">
        <Info size={16} weight="duotone" /> Como funciona o cálculo
      </h3>
      <div className="mt-3 text-sm text-slate-600 leading-relaxed space-y-2 max-w-4xl">
        <p>
          O <strong>ponto de equilíbrio</strong> é o faturamento mínimo necessário para
          que a empresa pague todas as suas despesas sem ter lucro nem prejuízo. Quando
          existem impostos cobrados sobre o faturamento (e não sobre o lucro), parte de
          cada real recebido já vai para o governo antes de cobrir as despesas — por isso
          o faturamento mínimo precisa ser maior que o total de despesas.
        </p>
        <p>
          Para obter uma <strong>margem de lucro</strong> sobre as vendas, o faturamento
          precisa ser ainda maior: deve cobrir despesas, impostos e ainda sobrar o
          percentual desejado como lucro líquido. A fórmula{" "}
          <code className="bg-white border border-slate-200 rounded px-1 py-0.5 font-mono text-xs">
            Despesas ÷ (1 − impostos% − CMV% − margem%)
          </code>{" "}
          entrega exatamente esse valor.
        </p>
        <p className="text-xs text-slate-500">
          Os dados são salvos automaticamente no navegador e ficam separados por usuário neste dispositivo. Use o botão “Exportar PDF” para gerar um relatório
          do mês ativo ou do comparativo.
        </p>
      </div>
    </section>
  );
}
