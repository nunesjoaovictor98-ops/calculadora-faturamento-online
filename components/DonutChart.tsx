"use client";

import { useMemo } from "react";

export type DonutSlice = {
  label: string;
  value: number;
  color: string;
};

type DonutChartProps = {
  slices: DonutSlice[];
  centerLabel?: string;
  centerValue?: string;
  size?: number;
};

/**
 * Gráfico de donut em SVG puro, sem dependências externas.
 * Os valores são normalizados internamente para somar 360°.
 */
export function DonutChart({
  slices,
  centerLabel,
  centerValue,
  size = 220,
}: DonutChartProps) {
  const radius = size / 2;
  const stroke = size * 0.16;
  const innerRadius = radius - stroke;
  const circumference = 2 * Math.PI * (radius - stroke / 2);

  const { segments, total } = useMemo(() => {
    const total = slices.reduce((sum, s) => sum + Math.max(0, s.value), 0);
    let offset = 0;
    const segments = slices.map((slice) => {
      const value = Math.max(0, slice.value);
      const fraction = total > 0 ? value / total : 0;
      const dash = fraction * circumference;
      const seg = {
        ...slice,
        dash,
        gap: circumference - dash,
        offset: -offset,
      };
      offset += dash;
      return seg;
    });
    return { segments, total };
  }, [slices, circumference]);

  return (
    <div className="flex flex-col items-center gap-4">
      <div className="relative" style={{ width: size, height: size }}>
        <svg
          width={size}
          height={size}
          viewBox={`0 0 ${size} ${size}`}
          className="-rotate-90"
        >
          <circle
            cx={radius}
            cy={radius}
            r={radius - stroke / 2}
            fill="none"
            stroke="oklch(0.96 0.01 200)"
            strokeWidth={stroke}
          />
          {total > 0 &&
            segments.map((seg, i) => {
              if (seg.dash <= 0) return null;
              return (
                <circle
                  key={i}
                  cx={radius}
                  cy={radius}
                  r={radius - stroke / 2}
                  fill="none"
                  stroke={seg.color}
                  strokeWidth={stroke}
                  strokeDasharray={`${seg.dash} ${seg.gap}`}
                  strokeDashoffset={seg.offset}
                  strokeLinecap="butt"
                  style={{
                    transition: "stroke-dasharray 0.5s ease, stroke-dashoffset 0.5s ease",
                  }}
                />
              );
            })}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
          {centerValue && (
            <span className="text-xl font-bold text-slate-800 leading-tight">
              {centerValue}
            </span>
          )}
          {centerLabel && (
            <span className="text-xs text-slate-500 mt-0.5">{centerLabel}</span>
          )}
        </div>
      </div>

      <div className="w-full space-y-2">
        {slices.map((slice, i) => {
          const pct = total > 0 ? (Math.max(0, slice.value) / total) * 100 : 0;
          return (
            <div key={i} className="flex items-center gap-2 text-sm">
              <span
                className="h-3 w-3 rounded-sm shrink-0"
                style={{ backgroundColor: slice.color }}
              />
              <span className="text-slate-600 flex-1 truncate">{slice.label}</span>
              <span className="font-medium text-slate-800 tabular-nums">
                {pct.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
