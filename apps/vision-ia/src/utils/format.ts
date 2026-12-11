import type {
  AnalysisConfidence,
  ObjectAnalysis,
  SceneAnalysis,
} from "../types";

export function formatScore(score: number): string {
  // Confiança é estimativa, não medida exata: nunca apresente 100%.
  const percent = Math.round(Math.min(1, Math.max(0, score)) * 100);
  return `≈ ${Math.min(99, percent)}%`;
}

export function confidenceFromScore(score: number): AnalysisConfidence {
  if (score >= 0.72) return "alta";
  if (score >= 0.48) return "media";
  return "baixa";
}

export function confidenceLabel(confidence: AnalysisConfidence): string {
  switch (confidence) {
    case "alta":
      return "Alta";
    case "media":
      return "Média";
    default:
      return "Baixa";
  }
}

export function formatDateTime(timestamp: number): string {
  try {
    return new Intl.DateTimeFormat("pt-BR", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(timestamp));
  } catch {
    return new Date(timestamp).toLocaleString("pt-BR");
  }
}

export function formatTime(timestamp: number): string {
  try {
    return new Intl.DateTimeFormat("pt-BR", {
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(timestamp));
  } catch {
    return new Date(timestamp).toLocaleTimeString("pt-BR");
  }
}

export function formatDuration(ms: number): string {
  if (ms < 1000) return `${Math.round(ms)} ms`;
  return `${(ms / 1000).toLocaleString("pt-BR", {
    maximumFractionDigits: 1,
    minimumFractionDigits: 1,
  })} s`;
}

export function truncate(value: string, maxLength: number): string {
  const clean = value.replace(/\s+/g, " ").trim();
  if (clean.length <= maxLength) return clean;
  return `${clean.slice(0, Math.max(0, maxLength - 1)).trimEnd()}…`;
}

export function objectAnalysisToText(analysis: ObjectAnalysis): string {
  const lines: string[] = [
    "VISUAL AI — ANÁLISE DE OBJETO",
    "",
    `Nome: ${analysis.nome}`,
    `Categoria: ${analysis.categoria}`,
    `Confiança da análise: ${confidenceLabel(analysis.confiancaAnalise)}${analysis.statusIdentificacao ? ` · ${analysis.statusIdentificacao}` : ""}`,
    "",
    `Descrição: ${analysis.descricao}`,
  ];

  const sections: Array<[string, string]> = [
    ["Para que serve", analysis.funcao],
    ["Como funciona", analysis.comoFunciona],
  ];
  for (const [title, value] of sections) {
    if (value) lines.push(`\n${title}: ${value}`);
  }

  const lists: Array<[string, string[]]> = [
    ["Características", analysis.caracteristicas],
    ["Materiais", analysis.materiais],
    ["Possíveis marcas e modelos", analysis.marcasModelos],
    ["Componentes", analysis.componentes],
    ["Curiosidades", analysis.curiosidades],
    ["Aplicações", analysis.aplicacoes],
  ];
  for (const [title, values] of lists) {
    if (values.length > 0) {
      lines.push(`\n${title}:`);
      values.forEach((value) => lines.push(`• ${value}`));
    }
  }

  if (analysis.historia) lines.push(`\nContexto histórico: ${analysis.historia}`);
  if (analysis.avisoIncerteza) lines.push(`\nObservação: ${analysis.avisoIncerteza}`);
  lines.push("\nAnálise gerada pelo Visual AI com apoio de inteligência artificial.");
  return lines.join("\n");
}

export function sceneAnalysisToText(analysis: SceneAnalysis): string {
  const lines: string[] = [
    "VISUAL AI — ANÁLISE DE CENA",
    "",
    `Título: ${analysis.titulo}`,
    "",
    `Resumo: ${analysis.resumo}`,
  ];

  if (analysis.objetos.length > 0) {
    lines.push("\nObjetos identificados:");
    analysis.objetos.forEach((object) => {
      lines.push(
        `• ${object.nome} (${object.categoria}, confiança ${confidenceLabel(object.confianca)}): ${object.descricao}`,
      );
    });
  }

  if (analysis.contexto) lines.push(`\nContexto: ${analysis.contexto}`);
  if (analysis.curiosidades.length > 0) {
    lines.push("\nCuriosidades:");
    analysis.curiosidades.forEach((value) => lines.push(`• ${value}`));
  }
  if (analysis.avisoIncerteza) lines.push(`\nObservação: ${analysis.avisoIncerteza}`);
  lines.push("\nAnálise gerada pelo Visual AI com apoio de inteligência artificial.");
  return lines.join("\n");
}

export async function copyTextToClipboard(text: string): Promise<void> {
  if (navigator.clipboard && window.isSecureContext) {
    await navigator.clipboard.writeText(text);
    return;
  }

  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.style.position = "fixed";
  textarea.style.opacity = "0";
  textarea.style.pointerEvents = "none";
  document.body.appendChild(textarea);
  textarea.focus();
  textarea.select();
  const copied = document.execCommand("copy");
  textarea.remove();

  if (!copied) {
    throw new Error("O navegador não permitiu copiar o conteúdo.");
  }
}
