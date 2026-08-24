// Utilitários de formatação em padrão brasileiro (pt-BR)

/** Formata um número como moeda brasileira: R$ 1.234,56 */
export function formatBRL(value: number): string {
  if (!isFinite(value)) return "R$ 0,00";
  return value.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

/** Formata um número como moeda brasileira compacta para valores grandes: R$ 12,3 mil / R$ 1,2 mi */
export function formatBRLCompact(value: number): string {
  if (!isFinite(value)) return "R$ 0,00";
  const abs = Math.abs(value);
  if (abs >= 1_000_000) {
    return `R$ ${(value / 1_000_000).toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} mi`;
  }
  if (abs >= 1_000) {
    return `R$ ${(value / 1_000).toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} mil`;
  }
  return formatBRL(value);
}

/** Formata um percentual com uma casa decimal: 12,3% */
export function formatPercent(value: number): string {
  if (!isFinite(value)) return "0,0%";
  return `${value.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`;
}

/**
 * Converte uma string de moeda brasileira digitada pelo usuário ("1.234,56")
 * para número. Aceita "R$", espaços, pontos de milhar e vírgula decimal.
 */
export function parseBRL(input: string): number {
  if (!input) return 0;
  let s = input.trim();
  s = s.replace(/[R$\s]/g, "");
  if (s === "") return 0;
  // Se houver vírgula, ela é o separador decimal.
  if (s.includes(",")) {
    s = s.replace(/\./g, "").replace(",", ".");
  }
  const n = parseFloat(s);
  return isFinite(n) ? n : 0;
}

/** Formata um número para o formato de moeda brasileira enquanto o usuário digita. */
export function formatBRLInput(value: string): string {
  // Remove tudo que não for dígito
  const digits = value.replace(/\D/g, "");
  if (digits === "") return "";
  const num = parseInt(digits, 10) / 100;
  return num.toLocaleString("pt-BR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

/** Converte uma string de percentual digitada ("12,3") para número. */
export function parsePercent(input: string): number {
  if (!input) return 0;
  let s = input.trim().replace(/[%\s]/g, "");
  if (s === "") return 0;
  s = s.replace(".", "").replace(",", ".");
  const n = parseFloat(s);
  return isFinite(n) ? n : 0;
}

/** Formata um número de percentual para exibição em campo: "12,3" */
export function formatPercentInput(value: number): string {
  if (!isFinite(value) || value === 0) return "";
  return value.toLocaleString("pt-BR", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 2,
  });
}
