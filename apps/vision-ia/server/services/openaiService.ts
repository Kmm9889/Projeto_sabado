import OpenAI from "openai";
import type {
  AnalysisConfidence,
  IdentificationStatus,
  ObjectAnalysis,
  SceneAnalysis,
  SceneObject,
} from "../../shared/analysis";
import { config, isAiConfigured } from "../config";
import {
  buildObjectPrompt,
  objectAnalysisSchema,
  SCENE_PROMPT,
  sceneAnalysisSchema,
  SYSTEM_PROMPT,
} from "../schemas/analysisSchemas";
import { AppError } from "../utils/AppError";

let client: OpenAI | null = null;

function getClient(): OpenAI {
  if (!isAiConfigured()) {
    throw new AppError(
      503,
      "AI_NOT_CONFIGURED",
      "A análise com IA ainda não está configurada. Adicione GROQ_API_KEY (recomendado) ou OPENAI_API_KEY ao arquivo .env do servidor e reinicie o processo.",
    );
  }

  if (!client) {
    client = new OpenAI({
      apiKey: config.openaiApiKey,
      baseURL: config.openaiBaseUrl,
      timeout: config.requestTimeoutMs,
      maxRetries: 1,
    });
  }

  return client;
}

function asRecord(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null ? (value as Record<string, unknown>) : {};
}

function cleanString(value: unknown, fallback = "", maxLength = 4000): string {
  if (typeof value !== "string") {
    return fallback;
  }
  return (
    value
      // Alguns modelos inserem caracteres de controle (ex.: U+007F) no texto.
      .replace(/[\u0000-\u001F\u007F-\u009F]/g, "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, maxLength) || fallback
  );
}

function cleanArray(value: unknown, maxItems = 12): string[] {
  if (!Array.isArray(value)) {
    return [];
  }

  const seen = new Set<string>();
  const output: string[] = [];
  for (const item of value) {
    if (typeof item !== "string") continue;
    const cleaned = item.replace(/\s+/g, " ").trim().slice(0, 500);
    const key = cleaned.toLocaleLowerCase("pt-BR");
    if (!cleaned || seen.has(key)) continue;
    seen.add(key);
    output.push(cleaned);
    if (output.length >= maxItems) break;
  }
  return output;
}

function parseConfidence(value: unknown): AnalysisConfidence {
  return value === "alta" || value === "media" || value === "baixa" ? value : "baixa";
}

function parseIdentificationStatus(
  value: unknown,
  confidence: AnalysisConfidence,
  identified: boolean,
): IdentificationStatus {
  if (
    value === "confirmed" ||
    value === "probable" ||
    value === "uncertain" ||
    value === "unidentified"
  ) {
    return value;
  }
  if (!identified) return "unidentified";
  if (confidence === "alta") return "confirmed";
  if (confidence === "media") return "probable";
  return "uncertain";
}

function parseJsonContent(content: string): unknown {
  try {
    return JSON.parse(content);
  } catch {
    const fenced = content.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fenced) {
      try {
        return JSON.parse(fenced[1]);
      } catch {
        // Continua para o erro amigável abaixo.
      }
    }
    throw new AppError(
      502,
      "AI_INVALID_RESPONSE",
      "A IA retornou uma resposta que não pôde ser interpretada. Tente novamente.",
    );
  }
}

function normalizeObjectAnalysis(
  value: unknown,
  detection?: { label: string; score: number },
): ObjectAnalysis {
  const raw = asRecord(value);
  const rawName = cleanString(raw.nome, "", 160);
  const confiancaAnalise = parseConfidence(raw.confiancaAnalise);
  const identified =
    raw.objetoIdentificado === true &&
    rawName.length > 0 &&
    !/n[\u00e3a]o identificado/i.test(rawName);
  const avisoIncerteza = cleanString(raw.avisoIncerteza, "", 1200);
  const statusIdentificacao = parseIdentificationStatus(
    raw.statusIdentificacao,
    confiancaAnalise,
    identified,
  );
  const motivoStatus = cleanString(raw.motivoStatus, "", 280);
  const rotuloLocal = detection?.label ? cleanString(detection.label, "", 80) : "";

  if (!identified || statusIdentificacao === "unidentified") {
    return {
      objetoIdentificado: false,
      statusIdentificacao: "unidentified",
      nome: "Objeto n\u00e3o identificado",
      categoria: "N\u00e3o determinada",
      confiancaAnalise: "baixa",
      descricao:
        cleanString(raw.descricao, "", 2400) ||
        "N\u00e3o foi poss\u00edvel identificar o objeto com seguran\u00e7a na imagem.",
      funcao: "",
      comoFunciona: "",
      caracteristicas: cleanArray(raw.caracteristicas),
      materiais: [],
      marcasModelos: [],
      componentes: [],
      curiosidades: [],
      aplicacoes: [],
      historia: "",
      avisoIncerteza:
        avisoIncerteza ||
        "A imagem n\u00e3o oferece evid\u00eancias visuais suficientes para uma identifica\u00e7\u00e3o segura.",
      motivoStatus:
        motivoStatus ||
        "A evid\u00eancia visual n\u00e3o foi suficiente para confirmar o objeto.",
      rotuloLocal: rotuloLocal || undefined,
    };
  }

  const safeStatus: IdentificationStatus =
    statusIdentificacao === "confirmed" && confiancaAnalise === "baixa"
      ? "uncertain"
      : statusIdentificacao;

  return {
    objetoIdentificado: true,
    statusIdentificacao: safeStatus,
    nome: rawName,
    categoria: cleanString(raw.categoria, "N\u00e3o determinada", 120),
    confiancaAnalise,
    descricao: cleanString(raw.descricao, "", 2400),
    funcao: cleanString(raw.funcao, "", 1600),
    comoFunciona: cleanString(raw.comoFunciona, "", 2000),
    caracteristicas: cleanArray(raw.caracteristicas),
    materiais: cleanArray(raw.materiais),
    marcasModelos: cleanArray(raw.marcasModelos),
    componentes: cleanArray(raw.componentes),
    curiosidades: cleanArray(raw.curiosidades),
    aplicacoes: cleanArray(raw.aplicacoes),
    historia: cleanString(raw.historia, "", 2400),
    avisoIncerteza,
    motivoStatus:
      motivoStatus ||
      (safeStatus === "confirmed"
        ? "A imagem mostra detalhes visuais consistentes com a identifica\u00e7\u00e3o."
        : "A identifica\u00e7\u00e3o \u00e9 prov\u00e1vel, mas ainda h\u00e1 limita\u00e7\u00f5es visuais."),
    rotuloLocal: rotuloLocal || undefined,
  };
}

function normalizeSceneAnalysis(value: unknown): SceneAnalysis {
  const raw = asRecord(value);
  const identified = raw.objetoIdentificado === true;
  const objects: SceneObject[] = [];
  const avisoIncerteza = cleanString(raw.avisoIncerteza, "", 1200);

  if (identified && Array.isArray(raw.objetos)) {
    for (const item of raw.objetos.slice(0, 8)) {
      const object = asRecord(item);
      const name = cleanString(object.nome, "", 160);
      if (!name || /não identificado/i.test(name)) continue;
      objects.push({
        nome: name,
        categoria: cleanString(object.categoria, "Não determinada", 120),
        descricao: cleanString(object.descricao, "", 800),
        confianca: parseConfidence(object.confianca),
      });
    }
  }

  return {
    objetoIdentificado: objects.length > 0,
    titulo: cleanString(raw.titulo, "Cena analisada", 160),
    resumo: cleanString(raw.resumo, "", 2400),
    objetos: objects,
    contexto: cleanString(raw.contexto, "", 2000),
    curiosidades: identified ? cleanArray(raw.curiosidades) : [],
    avisoIncerteza:
      avisoIncerteza ||
      (objects.length === 0
        ? "Não foi possível identificar objetos com segurança nesta imagem."
        : ""),
  };
}

function toAppError(error: unknown): AppError {
  if (error instanceof AppError) {
    return error;
  }

  const errorRecord = asRecord(error);
  const status = Number(errorRecord.status);
  const code = typeof errorRecord.code === "string" ? errorRecord.code : "";
  const name = errorRecord.name;
  console.error(
    "[openai] falha do provedor:",
    status,
    code,
    typeof errorRecord.message === "string" ? errorRecord.message.slice(0, 600) : "",
  );

  if (name === "AbortError" || name === "APIConnectionTimeoutError") {
    return new AppError(
      504,
      "AI_TIMEOUT",
      "A análise demorou demais para responder. Tente novamente com uma imagem menor.",
    );
  }

  if (code === "insufficient_quota") {
    return new AppError(
      503,
      "AI_QUOTA_EXCEEDED",
      "A cota da conta do provedor de IA está esgotada. Verifique o plano e o faturamento da conta.",
    );
  }

  if (status === 401 || status === 403) {
    return new AppError(
      503,
      "AI_AUTH_ERROR",
      "A chave do provedor de IA foi recusada. Verifique GROQ_API_KEY/OPENAI_API_KEY e a OPENAI_BASE_URL no servidor.",
    );
  }

  if (status === 429) {
    return new AppError(
      429,
      "AI_UPSTREAM_RATE_LIMIT",
      "O limite de requisições do provedor de IA foi atingido. Aguarde um pouco e tente novamente.",
    );
  }

  if (status === 400 || status === 422) {
    return new AppError(
      422,
      "AI_INVALID_IMAGE",
      "O provedor de IA não conseguiu processar esta imagem. Tente outro enquadramento.",
    );
  }

  if (!Number.isFinite(status) || status >= 500) {
    return new AppError(
      502,
      "AI_UPSTREAM_ERROR",
      "Não foi possível concluir a análise no provedor de IA. Tente novamente em instantes.",
    );
  }

  return new AppError(
    502,
    "AI_UNKNOWN_ERROR",
    "A análise com IA falhou. Tente novamente em instantes.",
  );
}

export async function analyzeObjectImage(
  imageDataUrl: string,
  detection?: { label: string; score: number },
  contextImageDataUrl?: string,
  correction?: string,
): Promise<{ analysis: ObjectAnalysis; model: string }> {
  const openai = getClient();
  const startedAt = Date.now();

  try {
    const completion = await openai.chat.completions.create({
      model: config.openaiModel,
      store: false,
      // Limite do plano gratuito da Groq: 1000 tokens de saída por requisição.
      max_completion_tokens: 950,
      response_format: {
        type: "json_schema",
        json_schema: {
          name: "visual_ai_object_analysis",
          strict: true,
          schema: objectAnalysisSchema,
        },
      },
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        {
          role: "user",
          content: [
            {
              type: "text",
              text: buildObjectPrompt(detection, correction),
            },
            {
              type: "image_url",
              image_url: {
                url: imageDataUrl,
                detail: "high",
              },
            },
            ...(contextImageDataUrl
              ? ([
                  { type: "text", text: "Imagem de contexto (quadro completo). Use apenas para desambiguar o objeto recortado; nao identifique objetos fora do recorte." },
                  { type: "image_url", image_url: { url: contextImageDataUrl, detail: "auto" } },
                ] as const)
              : []),
          ],
        },
      ],
    });

    const message = completion.choices[0]?.message;
    if (message?.refusal) {
      throw new AppError(
        422,
        "AI_REFUSAL",
        "A IA não pôde analisar esta imagem. Utilize uma imagem nítida do objeto.",
      );
    }

    if (!message?.content) {
      throw new AppError(
        502,
        "AI_EMPTY_RESPONSE",
        "A IA não retornou uma análise. Tente novamente.",
      );
    }

    const parsed = parseJsonContent(message.content);
    const analysis = normalizeObjectAnalysis(parsed, detection);
    console.info(
      `[openai] objeto "${analysis.nome}" analisado em ${Date.now() - startedAt}ms (modelo ${config.openaiModel})`,
    );
    return { analysis, model: config.openaiModel };
  } catch (error) {
    throw toAppError(error);
  }
}

export async function analyzeSceneImage(
  imageDataUrl: string,
): Promise<{ analysis: SceneAnalysis; model: string }> {
  const openai = getClient();
  const startedAt = Date.now();

  try {
    const completion = await openai.chat.completions.create({
      model: config.openaiModel,
      store: false,
      max_completion_tokens: 800,
      response_format: {
        type: "json_schema",
        json_schema: {
          name: "visual_ai_scene_analysis",
          strict: true,
          schema: sceneAnalysisSchema,
        },
      },
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        {
          role: "user",
          content: [
            { type: "text", text: SCENE_PROMPT },
            {
              type: "image_url",
              image_url: {
                url: imageDataUrl,
                detail: "auto",
              },
            },
          ],
        },
      ],
    });

    const message = completion.choices[0]?.message;
    if (message?.refusal) {
      throw new AppError(
        422,
        "AI_REFUSAL",
        "A IA não pôde analisar esta cena. Tente outra imagem.",
      );
    }

    if (!message?.content) {
      throw new AppError(
        502,
        "AI_EMPTY_RESPONSE",
        "A IA não retornou uma análise. Tente novamente.",
      );
    }

    const parsed = parseJsonContent(message.content);
    const analysis = normalizeSceneAnalysis(parsed);
    console.info(
      `[openai] cena analisada em ${Date.now() - startedAt}ms (modelo ${config.openaiModel})`,
    );
    return { analysis, model: config.openaiModel };
  } catch (error) {
    throw toAppError(error);
  }
}

interface ObjectChatContext {
  analysis: ObjectAnalysis;
  title: string;
  question: string;
  history: Array<{ role: "user" | "assistant"; content: string }>;
  webContext?: string;
}

function objectFacts(analysis: ObjectAnalysis): string {
  return [
    `Nome provável: ${analysis.nome}`,
    `Categoria: ${analysis.categoria}`,
    `Confiança da identificação: ${analysis.confiancaAnalise}`,
    `Descrição: ${analysis.descricao}`,
    `Função: ${analysis.funcao}`,
    `Funcionamento: ${analysis.comoFunciona}`,
    `Características: ${analysis.caracteristicas.join("; ") || "não informadas"}`,
    `Materiais: ${analysis.materiais.join("; ") || "não informados"}`,
    `Marcas/modelos citados pela análise (não confirmados): ${
      analysis.marcasModelos.join("; ") || "nenhum"
    }`,
    `Componentes: ${analysis.componentes.join("; ") || "não informados"}`,
    `Aplicações: ${analysis.aplicacoes.join("; ") || "não informadas"}`,
    `História: ${analysis.historia || "não informada"}`,
    `Incerteza declarada: ${analysis.avisoIncerteza || "nenhuma"}`,
  ].join("\n");
}

export async function askAboutObject(
  context: ObjectChatContext,
): Promise<{ content: string; model: string }> {
  if (!isAiConfigured()) {
    throw new AppError(
      503,
      "AI_NOT_CONFIGURED",
      "O chat com IA ainda não está configurado. Adicione GROQ_API_KEY (recomendado) ou OPENAI_API_KEY ao .env do servidor.",
    );
  }

  const openai = getClient();
  const systemPrompt = [
    "Você é o assistente do Visual AI e conversa em português do Brasil sobre o objeto identificado pelo usuário.",
    "Responda apenas com base no contexto do objeto, no histórico da conversa e, quando houver, nos resultados de pesquisa web fornecidos.",
    "Nunca invente marcas, modelos, números de série, preços, lojas, links ou fontes. Se não houver evidência, diga o que não pode ser confirmado.",
    "Quando usar uma fonte web, cite o número correspondente entre colchetes, por exemplo [1].",
    "Seja direto, útil e técnico quando fizer sentido. Não repita o contexto inteiro.",
    "",
    "CONTEXTO DO OBJETO:",
    objectFacts(context.analysis),
    context.webContext
      ? `\nRESULTADOS DE PESQUISA WEB RECENTES (podem estar desatualizados; cite como apoio):\n${context.webContext}`
      : "",
  ]
    .filter(Boolean)
    .join("\n");

  try {
    const completion = await openai.chat.completions.create({
      model: config.openaiModel,
      store: false,
      max_completion_tokens: 850,
      messages: [
        { role: "system", content: systemPrompt },
        ...context.history.slice(-12),
        { role: "user", content: context.question.slice(0, 2000) },
      ],
    });

    const message = completion.choices[0]?.message;
    if (message?.refusal) {
      throw new AppError(
        422,
        "AI_REFUSAL",
        "A IA não pôde responder essa pergunta. Tente reformulá-la.",
      );
    }

    const content = cleanString(message?.content, "", 8000);
    if (!content) {
      throw new AppError(
        502,
        "AI_EMPTY_RESPONSE",
        "A IA não retornou uma resposta. Tente novamente.",
      );
    }

    return { content, model: config.openaiModel };
  } catch (error) {
    throw toAppError(error);
  }
}
