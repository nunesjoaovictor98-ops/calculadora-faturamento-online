"use client";

import { useMemo } from "react";
import { formatBRLCompact } from "@/lib/format";

type Bar = {
  label: string;
  despesas: number;
  faturamento: number;
};

type Props = {
  bars: Bar[];
};

/**
 * Gráfico de barras agrupadas em SVG puro comparando Despesas e Faturamento
 * Necessário por mês. Sem dependências externas.
 */
export function ComparativoChart({ bars }: Props) {
  const W = 760;
  const H = 300;
  const padLeft = 56;
  const padRight = 16;
  const padTop = 24;
  const padBottom = 56;

  const { maxVal, ticks } = useMemo(() => {
    const all = bars.flatMap((b) => [b.despesas, b.faturamento]);
    const maxRaw = all.length ? Math.max(...all) : 0;
    // arredonda para cima para um número "redondo"
    const step = niceStep(maxRaw / 4);
    const maxVal = step * 4 || 1;
    const ticks = [0, step, step * 2, step * 3, maxVal];
    return { maxVal, ticks };
  }, [bars]);

  const plotW = W - padLeft - padRight;
  const plotH = H - padTop - padBottom;
  const groupW = bars.length > 0 ? plotW / bars.length : plotW;
  const barW = Math.min(26, groupW * 0.32);

  const y = (v: number) => padTop + plotH - (v / maxVal) * plotH;

  return (
    <div className="w-full overflow-x-auto">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full min-w-[560px]"
        style={{ height: "auto" }}
      >
        {/* Eixo Y + grid */}
        {ticks.map((t, i) => (
          <g key={i}>
            <line
              x1={padLeft}
              x2={W - padRight}
              y1={y(t)}
              y2={y(t)}
              stroke="#e2e8f0"
              strokeWidth={1}
            />
            <text
              x={padLeft - 8}
              y={y(t) + 3}
              textAnchor="end"
              fontSize={10}
              fill="#94a3b8"
            >
              {formatBRLCompact(t)}
            </text>
          </g>
        ))}

        {/* Barras */}
        {bars.map((b, i) => {
          const cx = padLeft + groupW * i + groupW / 2;
          const hDesp = (b.despesas / maxVal) * plotH;
          const hFat = (b.faturamento / maxVal) * plotH;
          return (
            <g key={i}>
              <rect
                x={cx - barW - 2}
                y={y(b.despesas)}
                width={barW}
                height={Math.max(0, hDesp)}
                rx={3}
                fill="oklch(0.55 0.13 235)"
              />
              <rect
                x={cx + 2}
                y={y(b.faturamento)}
                width={barW}
                height={Math.max(0, hFat)}
                rx={3}
                fill="oklch(0.62 0.16 150)"
              />
              {/* Label do mês */}
              <text
                x={cx}
                y={H - padBottom + 18}
                textAnchor="middle"
                fontSize={10}
                fill="#475569"
                fontWeight={600}
              >
                {truncate(b.label, 12)}
              </text>
            </g>
          );
        })}

        {/* Eixo X */}
        <line
          x1={padLeft}
          x2={W - padRight}
          y1={padTop + plotH}
          y2={padTop + plotH}
          stroke="#cbd5e1"
          strokeWidth={1}
        />
      </svg>

      {/* Legenda */}
      <div className="flex items-center justify-center gap-6 mt-2">
        <span className="flex items-center gap-2 text-xs text-slate-600">
          <span
            className="h-3 w-3 rounded-sm"
            style={{ backgroundColor: "oklch(0.55 0.13 235)" }}
          />
          Despesas
        </span>
        <span className="flex items-center gap-2 text-xs text-slate-600">
          <span
            className="h-3 w-3 rounded-sm"
            style={{ backgroundColor: "oklch(0.62 0.16 150)" }}
          />
          Faturamento Necessário
        </span>
      </div>
    </div>
  );
}

function niceStep(raw: number): number {
  if (raw <= 0) return 1;
  const pow = Math.pow(10, Math.floor(Math.log10(raw)));
  const n = raw / pow;
  let step: number;
  if (n < 1.5) step = 1;
  else if (n < 3) step = 2;
  else if (n < 7) step = 5;
  else step = 10;
  return step * pow;
}

function truncate(s: string, n: number): string {
  return s.length > n ? s.slice(0, n - 1) + "…" : s;
}
