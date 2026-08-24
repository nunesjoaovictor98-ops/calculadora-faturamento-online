// Geração de PDF (jsPDF) — relatório do mês ativo e comparativo entre meses.
"use client";

import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import {
  type Mes,
  type Calculo,
  calcularMes,
  CATEGORIAS,
} from "./calc";
import { formatBRL, formatPercent } from "./format";

type Margins = { top: number; left: number; right: number; bottom: number };

const AZUL: [number, number, number] = [37, 99, 235];
const CINZA_ESCURO: [number, number, number] = [30, 41, 59];
const CINZA_CLARO: [number, number, number] = [241, 245, 249];
const VERDE: [number, number, number] = [5, 150, 105];
const VERMELHO: [number, number, number] = [220, 38, 38];

function fmtMoney(v: number): string {
  return formatBRL(v);
}

function fmtPct(v: number): string {
  return formatPercent(v);
}

function variacaoPct(atual: number, anterior: number): number | null {
  if (!anterior || anterior === 0) return null;
  return ((atual - anterior) / Math.abs(anterior)) * 100;
}

/** Cria o documento e desenha o cabeçalho padrão. Retorna o doc e a posição Y atual. */
function cabecalho(
  doc: jsPDF,
  empresa: string,
  subtitulo: string,
  margins: Margins
): number {
  const pageW = doc.internal.pageSize.getWidth();

  // Faixa azul superior
  doc.setFillColor(...AZUL);
  doc.rect(0, 0, pageW, 28, "F");

  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(15);
  doc.text("Calculadora de Faturamento Necessário", margins.left, 13);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.text("Relatório de planejamento financeiro", margins.left, 20);

  // Empresa + subtítulo
  let y = 40;
  doc.setTextColor(...CINZA_ESCURO);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(13);
  const nomeEmpresa = empresa.trim() || "Empresa não informada";
  doc.text(nomeEmpresa, margins.left, y);

  y += 6;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor(100, 116, 139);
  doc.text(subtitulo, margins.left, y);

  // Data de geração
  const data = new Date().toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
  doc.text(`Gerado em ${data}`, pageW - margins.right, y, { align: "right" });

  y += 4;
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.5);
  doc.line(margins.left, y, pageW - margins.right, y);

  return y + 8;
}

function rodape(doc: jsPDF, margins: Margins) {
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const total = doc.getNumberOfPages();
  for (let i = 1; i <= total; i++) {
    doc.setPage(i);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(148, 163, 184);
    doc.text(
      "Ferramenta de apoio à gestão financeira. Os resultados são estimativas e não substituem a orientação de um contador.",
      margins.left,
      pageH - 10
    );
    doc.text(`Página ${i} de ${total}`, pageW - margins.right, pageH - 10, {
      align: "right",
    });
  }
}

/** Desenha uma caixa de resumo com indicadores do mês. */
function caixaResumo(
  doc: jsPDF,
  calc: Calculo,
  mes: Mes,
  x: number,
  y: number,
  w: number,
  margins: Margins
): number {
  const pageW = doc.internal.pageSize.getWidth();
  const colW = (pageW - margins.left - margins.right) / 4;
  const h = 26;

  const itens = [
    { label: "Total de Despesas", valor: fmtMoney(calc.totalDespesas) },
    { label: "Ponto de Equilíbrio", valor: fmtMoney(calc.faturamentoMinimo) },
    { label: "Faturamento Necessário", valor: fmtMoney(calc.faturamentoComLucro) },
    { label: "CMV Projetado", valor: fmtMoney(calc.cmvRS) },
    { label: "Lucro Líquido Projetado", valor: fmtMoney(calc.lucroProjetado) },
    { label: "Margem Líquida Final", valor: fmtPct(calc.margemLiquida) },
  ];

  itens.forEach((it, i) => {
    const cx = x + i * colW;
    doc.setFillColor(...CINZA_CLARO);
    doc.roundedRect(cx, y, colW - 3, h, 2, 2, "F");
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(it.label.toUpperCase(), cx + 4, y + 7);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.setTextColor(...CINZA_ESCURO);
    doc.text(it.valor, cx + 4, y + 16);
    if (i === 3) {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(7.5);
      doc.setTextColor(100, 116, 139);
      doc.text(`${fmtPct(mes.margemLucro)} de margem`, cx + 4, y + 22);
    }
  });

  return y + h + 6;
}

export function gerarPdfMes(empresa: string, mes: Mes): void {
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const margins: Margins = { top: 36, left: 14, right: 14, bottom: 18 };
  const pageW = doc.internal.pageSize.getWidth();
  const calc = calcularMes(mes);

  let y = cabecalho(doc, empresa, `Mês de referência: ${mes.label}`, margins);

  // Configurações do mês
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.setTextColor(...CINZA_ESCURO);
  doc.text("Parâmetros", margins.left, y);
  y += 2;
  autoTable(doc, {
    startY: y,
    margin: { left: margins.left, right: margins.right },
    theme: "plain",
    styles: { fontSize: 9, cellPadding: 2 },
    body: [
      [
        `Margem de lucro desejada: ${fmtPct(mes.margemLucro)}`,
        `Impostos sobre faturamento: ${fmtPct(mes.impostos)}`,
        `CMV sobre faturamento: ${fmtPct(mes.cmv ?? 0)}`,
      ],
    ],
  });
  y = (doc as any).lastAutoTable.finalY + 6;

  // Resumo
  y = caixaResumo(doc, calc, mes, margins.left, y, pageW, margins);
  y += 2;

  // Tabela de despesas
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.setTextColor(...CINZA_ESCURO);
  doc.text("Detalhamento de Despesas", margins.left, y);
  y += 2;

  const body = mes.despesas.map((d) => [
    d.descricao,
    d.categoria,
    fmtMoney(d.valor),
  ]);

  autoTable(doc, {
    startY: y,
    head: [["Descrição", "Categoria", "Valor (R$)"]],
    body: body.length ? body : [["—", "—", "—"]],
    foot: [
      [
        { content: "Total de Despesas", colSpan: 2, styles: { halign: "right" } },
        fmtMoney(calc.totalDespesas),
      ],
    ],
    margin: { left: margins.left, right: margins.right },
    styles: { fontSize: 9, cellPadding: 2.5 },
    headStyles: { fillColor: AZUL, textColor: 255, fontStyle: "bold" },
    footStyles: { fillColor: CINZA_CLARO, textColor: CINZA_ESCURO, fontStyle: "bold" },
    columnStyles: {
      1: { halign: "center", cellWidth: 35 },
      2: { halign: "right", cellWidth: 40 },
    },
    didDrawPage: () => {},
  });
  y = (doc as any).lastAutoTable.finalY + 8;

  // Resumo por categoria
  if (mes.despesas.length > 0) {
    if (y > 230) {
      doc.addPage();
      y = margins.top;
    }
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10);
    doc.setTextColor(...CINZA_ESCURO);
    doc.text("Despesas por Categoria", margins.left, y);
    y += 2;

    const porCat = CATEGORIAS.map((c) => {
      const total = mes.despesas
        .filter((d) => d.categoria === c)
        .reduce((s, d) => s + d.valor, 0);
      return { c, total };
    }).filter((x) => x.total > 0);

    autoTable(doc, {
      startY: y,
      head: [["Categoria", "Valor (R$)", "% do total"]],
      body: porCat.map((x) => [
        x.c,
        fmtMoney(x.total),
        calc.totalDespesas > 0
          ? fmtPct((x.total / calc.totalDespesas) * 100)
          : "0,0%",
      ]),
      foot: [
        [
          { content: "Total", styles: { halign: "left" } },
          fmtMoney(calc.totalDespesas),
          "100,0%",
        ],
      ],
      margin: { left: margins.left, right: margins.right },
      styles: { fontSize: 9, cellPadding: 2.5 },
      headStyles: { fillColor: CINZA_ESCURO, textColor: 255 },
      footStyles: { fillColor: CINZA_CLARO, textColor: CINZA_ESCURO, fontStyle: "bold" },
      columnStyles: {
        1: { halign: "right" },
        2: { halign: "right" },
      },
    });
    y = (doc as any).lastAutoTable.finalY + 8;
  }

  // Aviso de inviabilidade
  if (calc.inviavel) {
    if (y > 240) {
      doc.addPage();
      y = margins.top;
    }
    doc.setFillColor(254, 243, 199);
    doc.roundedRect(margins.left, y, pageW - margins.left - margins.right, 16, 2, 2, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    doc.setTextColor(120, 53, 15);
    doc.text(
      "Cenário inviável: a soma de impostos, CMV e margem de lucro é igual ou superior a 100%.",
      margins.left + 4,
      y + 7
    );
    doc.setFont("helvetica", "normal");
    doc.text(
      "Reduza um dos percentuais para tornar o cálculo viável.",
      margins.left + 4,
      y + 13
    );
  }

  rodape(doc, margins);

  const nomeArquivo = `faturamento-${(mes.label || "mes")
    .toLowerCase()
    .replace(/\s+/g, "-")}.pdf`;
  doc.save(nomeArquivo);
}

export function gerarPdfComparativo(empresa: string, meses: Mes[]): void {
  const doc = new jsPDF({ unit: "mm", format: "a4", orientation: "landscape" });
  const margins: Margins = { top: 36, left: 14, right: 14, bottom: 18 };
  const pageW = doc.internal.pageSize.getWidth();

  let y = cabecalho(
    doc,
    empresa,
    `Comparativo de ${meses.length} mês(es)`,
    margins
  );

  const calcs = meses.map((m) => ({ mes: m, calc: calcularMes(m) }));

  // Tabela principal: linhas = indicadores, colunas = meses
  const head = [["Indicador", ...meses.map((m) => m.label)]];

  const body = [
    [
      "Total de Despesas",
      ...calcs.map((c) => fmtMoney(c.calc.totalDespesas)),
    ],
    [
      "Faturamento Necessário",
      ...calcs.map((c) => fmtMoney(c.calc.faturamentoComLucro)),
    ],
    [
      "Ponto de Equilíbrio",
      ...calcs.map((c) => fmtMoney(c.calc.faturamentoMinimo)),
    ],
    ["CMV R$", ...calcs.map((c) => fmtMoney(c.calc.cmvRS))],
    ["CMV %", ...calcs.map((c) => fmtPct(c.mes.cmv ?? 0))],
    ["Lucro Líquido Projetado", ...calcs.map((c) => fmtMoney(c.calc.lucroProjetado))],
    ["Margem Líquida Final", ...calcs.map((c) => fmtPct(c.calc.margemLiquida))],
    [
      "Margem de Lucro",
      ...calcs.map((c) => fmtPct(c.mes.margemLucro)),
    ],
    [
      "Impostos s/ Faturamento",
      ...calcs.map((c) => fmtPct(c.mes.impostos)),
    ],
  ];

  autoTable(doc, {
    startY: y,
    head,
    body,
    margin: { left: margins.left, right: margins.right },
    styles: { fontSize: 8, cellPadding: 2.5, halign: "right" },
    headStyles: { fillColor: AZUL, textColor: 255, fontStyle: "bold", halign: "center" },
    columnStyles: { 0: { halign: "left", fontStyle: "bold", cellWidth: 50 } },
    didParseCell: (data) => {
      if (data.section === "body" && data.column.index === 0) {
        data.cell.styles.textColor = CINZA_ESCURO;
      }
    },
  });
  y = (doc as any).lastAutoTable.finalY + 6;

  // Variação percentual entre meses consecutivos
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.setTextColor(...CINZA_ESCURO);
  doc.text("Variação Percentual (mês a mês)", margins.left, y);
  y += 2;

  const varHead = [
    ["Indicador", ...meses.slice(1).map((m, i) => `${meses[i].label} → ${m.label}`)],
  ];

  function linhaVar(
    label: string,
    valores: number[]
  ): any[] {
    const row: any[] = [label];
    for (let i = 1; i < valores.length; i++) {
      const v = variacaoPct(valores[i], valores[i - 1]);
      if (v === null) {
        row.push("—");
      } else {
        const sinal = v >= 0 ? "↑" : "↓";
        const txt = `${sinal} ${fmtPct(Math.abs(v))}`;
        row.push({
          content: txt,
          styles: {
            textColor: (v >= 0 ? VERDE : VERMELHO) as [number, number, number],
            halign: "right",
          },
        });
      }
    }
    return row;
  }

  const varBody: any[] = [
    linhaVar(
      "Despesas",
      calcs.map((c) => c.calc.totalDespesas)
    ),
    linhaVar(
      "Faturamento",
      calcs.map((c) => c.calc.faturamentoComLucro)
    ),
    linhaVar(
      "Lucro",
      calcs.map((c) => c.calc.lucroProjetado)
    ),
  ];

  autoTable(doc, {
    startY: y,
    head: varHead,
    body: varBody,
    margin: { left: margins.left, right: margins.right },
    styles: { fontSize: 8, cellPadding: 2.5, halign: "right" },
    headStyles: { fillColor: CINZA_ESCURO, textColor: 255, fontStyle: "bold", halign: "center" },
    columnStyles: { 0: { halign: "left", fontStyle: "bold", cellWidth: 50 } },
  });
  y = (doc as any).lastAutoTable.finalY + 6;

  // Resumo primeiro vs último
  if (meses.length >= 2) {
    const primeiro = calcs[0];
    const ultimo = calcs[calcs.length - 1];
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10);
    doc.setTextColor(...CINZA_ESCURO);
    doc.text(
      `Resumo: ${primeiro.mes.label} → ${ultimo.mes.label}`,
      margins.left,
      y
    );
    y += 2;

    const resumoHead = [["Indicador", primeiro.mes.label, ultimo.mes.label, "Variação total"]];
    function resumoRow(label: string, a: number, b: number): any[] {
      const v = variacaoPct(b, a);
      const txt =
        v === null
          ? "—"
          : `${v >= 0 ? "↑" : "↓"} ${fmtPct(Math.abs(v))}`;
      return [
        label,
        fmtMoney(a),
        fmtMoney(b),
        {
          content: txt,
          styles: {
            textColor: v === null ? CINZA_ESCURO : v >= 0 ? VERDE : VERMELHO,
            halign: "right",
            fontStyle: "bold",
          },
        },
      ];
    }
    const resumoBody = [
      resumoRow("Despesas", primeiro.calc.totalDespesas, ultimo.calc.totalDespesas),
      resumoRow(
        "Faturamento",
        primeiro.calc.faturamentoComLucro,
        ultimo.calc.faturamentoComLucro
      ),
      resumoRow("Lucro", primeiro.calc.lucroProjetado, ultimo.calc.lucroProjetado),
    ];

    autoTable(doc, {
      startY: y,
      head: resumoHead,
      body: resumoBody,
      margin: { left: margins.left, right: margins.right },
      styles: { fontSize: 9, cellPadding: 2.5, halign: "right" },
      headStyles: { fillColor: AZUL, textColor: 255, fontStyle: "bold", halign: "center" },
      columnStyles: { 0: { halign: "left", fontStyle: "bold", cellWidth: 50 } },
    });
  }

  rodape(doc, margins);
  doc.save("comparativo-faturamento.pdf");
}
