import type { Response } from "express";
import type {
  ChatMessage,
  ObjectAnalysis,
  ObjectChatResponse,
  SourceReference,
} from "../../shared/analysis";
import { getUserId, type AuthenticatedRequest } from "../middleware/auth";
import { askAboutObject } from "../services/openaiService";
import { researchForChat } from "../services/searchService";
import { getSupabaseAdmin } from "../services/supabaseAdmin";
import { AppError } from "../utils/AppError";

interface ChatBody {
  analysisId?: string;
  analysis?: ObjectAnalysis;
  title?: string;
  message?: string;
  research?: boolean;
}

const TIME_SENSITIVE_PATTERN =
  /pre[cç]o|comprar|onde|loja|lan[cç]amento|atual|hoje|202[4-9]|modelo|vers[aã]o|garantia|assist[eê]ncia|dispon[ií]vel|usado/i;

function cleanString(value: unknown, max: number): string {
  return typeof value === "string"
    ? value.replace(/\s+/g, " ").trim().slice(0, max)
    : "";
}

function isObjectAnalysis(value: unknown): value is ObjectAnalysis {
  if (typeof value !== "object" || value === null) return false;
  const raw = value as Record<string, unknown>;
  return typeof raw.nome === "string" && Array.isArray(raw.caracteristicas);
}

async function resolveAnalysis(
  userId: string | null,
  body: ChatBody,
): Promise<{
  analysisId: string | null;
  title: string;
  analysis: ObjectAnalysis;
}> {
  if (body.analysisId) {
    if (!userId) {
      throw new AppError(
        401,
        "AUTH_REQUIRED",
        "Entre na sua conta para conversar sobre uma análise salva.",
      );
    }
    if (!/^[0-9a-f-]{36}$/i.test(body.analysisId)) {
      throw new AppError(400, "INVALID_ID", "Identificador de análise inválido.");
    }

    const admin = getSupabaseAdmin();
    const { data, error } = await admin
      .from("analyses")
      .select("id,title,kind,analysis")
      .eq("id", body.analysisId)
      .eq("user_id", userId)
      .maybeSingle();

    if (error) {
      throw new AppError(502, "ANALYSIS_READ_FAILED", "Não foi possível carregar a análise.");
    }
    if (!data) {
      throw new AppError(404, "ANALYSIS_NOT_FOUND", "Análise não encontrada.");
    }
    if (data.kind !== "object" || !isObjectAnalysis(data.analysis)) {
      throw new AppError(
        400,
        "CHAT_UNSUPPORTED_KIND",
        "O chat com contexto está disponível apenas para objetos identificados.",
      );
    }

    return {
      analysisId: data.id as string,
      title: String(data.title ?? ""),
      analysis: data.analysis,
    };
  }

  if (!isObjectAnalysis(body.analysis)) {
    throw new AppError(
      400,
      "MISSING_ANALYSIS",
      "A análise do objeto é necessária para iniciar a conversa.",
    );
  }

  return {
    analysisId: null,
    title: cleanString(body.title, 160) || body.analysis.nome,
    analysis: body.analysis,
  };
}

async function getOrCreateThread(
  userId: string,
  analysisId: string,
  title: string,
): Promise<{ threadId: string; history: Array<{ role: "user" | "assistant"; content: string }> }> {
  const admin = getSupabaseAdmin();
  const { data: existing } = await admin
    .from("chat_threads")
    .select("id")
    .eq("analysis_id", analysisId)
    .eq("user_id", userId)
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  let threadId = existing?.id as string | undefined;
  if (!threadId) {
    const { data, error } = await admin
      .from("chat_threads")
      .insert({
        analysis_id: analysisId,
        user_id: userId,
        title: title.slice(0, 160) || "Conversa sobre o objeto",
      })
      .select("id")
      .single();

    if (error || !data) {
      throw new AppError(502, "CHAT_THREAD_FAILED", "Não foi possível iniciar a conversa.");
    }
    threadId = data.id as string;
  }

  const { data: messages } = await admin
    .from("chat_messages")
    .select("role,content")
    .eq("thread_id", threadId)
    .eq("user_id", userId)
    .order("created_at", { ascending: true })
    .limit(24);

  const history = (messages ?? [])
    .filter(
      (message): message is { role: "user" | "assistant"; content: string } =>
        (message.role === "user" || message.role === "assistant") &&
        typeof message.content === "string",
    )
    .map((message) => ({ role: message.role, content: message.content }));

  return { threadId, history };
}

async function persistExchange(
  userId: string,
  threadId: string,
  question: string,
  answer: string,
  sources: SourceReference[],
): Promise<void> {
  const admin = getSupabaseAdmin();
  const { error } = await admin.from("chat_messages").insert([
    {
      thread_id: threadId,
      user_id: userId,
      role: "user",
      content: question,
      sources: [],
    },
    {
      thread_id: threadId,
      user_id: userId,
      role: "assistant",
      content: answer,
      sources,
    },
  ]);

  if (error) {
    console.warn("[chat] Não foi possível salvar a conversa:", error.message);
    return;
  }

  await admin
    .from("chat_threads")
    .update({ updated_at: new Date().toISOString() })
    .eq("id", threadId)
    .eq("user_id", userId);
}

export async function chatMessages(
  req: AuthenticatedRequest,
  res: Response,
): Promise<void> {
  const userId = getUserId(req);
  const analysisId = String(req.params.analysisId ?? "").trim();
  if (!/^[0-9a-f-]{36}$/i.test(analysisId)) {
    throw new AppError(400, "INVALID_ID", "Identificador de análise inválido.");
  }

  const admin = getSupabaseAdmin();
  const { data: thread } = await admin
    .from("chat_threads")
    .select("id")
    .eq("analysis_id", analysisId)
    .eq("user_id", userId)
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (!thread) {
    res.json({ messages: [] });
    return;
  }

  const { data } = await admin
    .from("chat_messages")
    .select("id,role,content,sources,created_at")
    .eq("thread_id", thread.id)
    .eq("user_id", userId)
    .order("created_at", { ascending: true })
    .limit(100);

  const messages: ChatMessage[] = (data ?? [])
    .filter(
      (message) =>
        (message.role === "user" || message.role === "assistant") &&
        typeof message.content === "string",
    )
    .map((message) => ({
      id: String(message.id),
      role: message.role as "user" | "assistant",
      content: String(message.content),
      createdAt: String(message.created_at),
      sources: Array.isArray(message.sources)
        ? (message.sources as SourceReference[])
        : [],
    }));

  res.setHeader("Cache-Control", "no-store");
  res.json({ messages });
}

export async function chat(
  req: AuthenticatedRequest,
  res: Response,
): Promise<void> {
  const userId = req.userId ?? null;
  if (typeof req.body !== "object" || req.body === null) {
    throw new AppError(400, "INVALID_BODY", "Requisição inválida.");
  }

  const body = req.body as ChatBody;
  const question = cleanString(body.message, 2000);
  if (question.length < 2) {
    throw new AppError(400, "EMPTY_QUESTION", "Digite uma pergunta sobre o objeto.");
  }

  const subject = await resolveAnalysis(userId, body);

  let threadId: string | null = null;
  let history: Array<{ role: "user" | "assistant"; content: string }> = [];

  if (subject.analysisId && userId) {
    const thread = await getOrCreateThread(
      userId,
      subject.analysisId,
      subject.title,
    );
    threadId = thread.threadId;
    history = thread.history;
  }

  const wantsResearch =
    body.research === true || TIME_SENSITIVE_PATTERN.test(question);

  const web = wantsResearch
    ? await researchForChat(`${subject.analysis.nome} ${question}`.slice(0, 220))
    : { context: "", sources: [] };

  const reply = await askAboutObject({
    analysis: subject.analysis,
    title: subject.title,
    question,
    history,
    webContext: web.context,
  });

  const createdAt = new Date().toISOString();
  const replyMessage: ChatMessage = {
    id: `assistant-${Date.now()}`,
    role: "assistant",
    content: reply.content,
    createdAt,
    sources: web.sources,
  };

  if (threadId && userId) {
    await persistExchange(
      userId,
      threadId,
      question,
      reply.content,
      web.sources,
    );
  }

  const payload: ObjectChatResponse = {
    threadId,
    model: reply.model,
    reply: replyMessage,
    sources: web.sources,
    persisted: Boolean(threadId),
  };

  res.json(payload);
}
