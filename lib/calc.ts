// Tipos, cálculo e persistência da Calculadora de Faturamento Necessário

export type Categoria =
  | "Fixa"
  | "Variável"
  | "Impostos"
  | "Pessoal"
  | "Aluguel"
  | "Outros";

export const CATEGORIAS: Categoria[] = [
  "Fixa",
  "Variável",
  "Impostos",
  "Pessoal",
  "Aluguel",
  "Outros",
];

export type Despesa = {
  id: string;
  descricao: string;
  categoria: Categoria;
  valor: number; // valor em R$
};

export type Mes = {
  id: string;
  label: string; // ex.: "Janeiro 2026"
  despesas: Despesa[];
  margemLucro: number; // % desejada sobre o faturamento
  impostos: number; // % sobre o faturamento
  cmv: number; // % do custo da mercadoria vendida sobre o faturamento
};

export type Calculo = {
  totalDespesas: number;
  faturamentoMinimo: number;
  faturamentoComLucro: number;
  lucroProjetado: number;
  impostosRS: number;
  cmvRS: number;
  percentualDespesas: number;
  margemBruta: number;
  margemLiquida: number;
  inviavel: boolean;
};

export function calcularMes(mes: Mes): Calculo {
  const t = mes.impostos ?? 0;
  const m = mes.margemLucro ?? 0;
  const c = mes.cmv ?? 0;
  const totalDespesas = mes.despesas.reduce((sum, d) => sum + d.valor, 0);
  const inviavel = t + c + m >= 100;

  const faturamentoMinimo = inviavel ? 0 : totalDespesas / (1 - t / 100 - c / 100);
  const faturamentoComLucro = inviavel
    ? 0
    : totalDespesas / (1 - t / 100 - c / 100 - m / 100);

  const impostosRS = (faturamentoComLucro * t) / 100;
  const cmvRS = (faturamentoComLucro * c) / 100;
  const lucroProjetado = (faturamentoComLucro * m) / 100;
  const percentualDespesas = faturamentoComLucro > 0 ? (totalDespesas / faturamentoComLucro) * 100 : 0;
  const margemBruta = Math.max(0, 100 - c);
  const margemLiquida = faturamentoComLucro > 0
    ? ((faturamentoComLucro - cmvRS - impostosRS - totalDespesas) / faturamentoComLucro) * 100
    : 0;

  return {
    totalDespesas,
    faturamentoMinimo,
    faturamentoComLucro,
    lucroProjetado,
    impostosRS,
    cmvRS,
    percentualDespesas,
    margemBruta,
    margemLiquida,
    inviavel,
  };
}

export function novoId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

const DESPESAS_EXEMPLO: Despesa[] = [
  { id: "ex1", descricao: "Aluguel do ponto comercial", categoria: "Aluguel", valor: 3500 },
  { id: "ex2", descricao: "Salários e encargos", categoria: "Pessoal", valor: 12000 },
  { id: "ex3", descricao: "Energia elétrica", categoria: "Fixa", valor: 850 },
  { id: "ex4", descricao: "Internet e telefone", categoria: "Fixa", valor: 320 },
  { id: "ex5", descricao: "Pró-labore", categoria: "Pessoal", valor: 4000 },
  { id: "ex6", descricao: "Material de escritório", categoria: "Outros", valor: 280 },
];

export function criarMesPadrao(label: string, comExemplo = false): Mes {
  return {
    id: novoId(),
    label,
    despesas: comExemplo ? DESPESAS_EXEMPLO.map((d) => ({ ...d, id: novoId() })) : [],
    margemLucro: 20,
    impostos: 0,
    cmv: 0,
  };
}

export function duplicarMes(mes: Mes, novoLabel: string): Mes {
  return {
    ...mes,
    id: novoId(),
    label: novoLabel,
    despesas: mes.despesas.map((d) => ({ ...d, id: novoId() })),
  };
}

// ---- Persistência ----

export type Estado = {
  empresa: string;
  meses: Mes[];
  ativoId: string;
};

const STORAGE_KEY = "calc-faturamento-v3";

function storageKey(userKey?: string) {
  return userKey ? `${STORAGE_KEY}:${userKey}` : STORAGE_KEY;
}

export function carregarEstado(userKey?: string): Estado | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(storageKey(userKey));
    if (!raw) return null;
    const data = JSON.parse(raw) as Estado;
    if (!data.meses || data.meses.length === 0) return null;
    if (!data.meses.find((m) => m.id === data.ativoId)) {
      data.ativoId = data.meses[0].id;
    }
    return data;
  } catch {
    return null;
  }
}

export function salvarEstado(estado: Estado, userKey?: string): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(storageKey(userKey), JSON.stringify(estado));
  } catch {
    // ignora
  }
}

export function estadoInicial(): Estado {
  const mes = criarMesPadrao("Janeiro 2026", true);
  return {
    empresa: "",
    meses: [mes],
    ativoId: mes.id,
  };
}

// Migra dados antigos (v2) para o novo formato, se existirem.
export function migrarV2(): Estado | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem("calc-faturamento-v2");
    if (!raw) return null;
    const data = JSON.parse(raw);
    if (!Array.isArray(data.despesas)) return null;
    const mes = criarMesPadrao("Janeiro 2026", false);
    mes.despesas = data.despesas;
    if (data.config) {
      mes.margemLucro = data.config.margemLucro ?? 20;
      mes.impostos = data.config.impostos ?? 0;
      mes.cmv = data.config.cmv ?? 0;
    }
    return { empresa: "", meses: [mes], ativoId: mes.id };
  } catch {
    return null;
  }
}
