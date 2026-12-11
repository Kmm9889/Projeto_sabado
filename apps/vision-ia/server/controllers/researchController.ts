import type { Response } from "express";
import type {
  ObjectAnalysis,
  PriceSearchResult,
  SourceReference,
} from "../../shared/analysis";
import type { AuthenticatedRequest } from "../middleware/auth";
import { researchPrices } from "../services/searchService";
import { getSupabaseAdmin } from "../services/supabaseAdmin";
import { AppError } from "../utils/AppError";

function cleanString(value: unknown, max: number): string {
  return typeof value === "string"
    ? value.replace(/\s+/g, " ").trim().slice(0, max)
    : "";
}

interface ResearchBody {
  analysisId?: string;
  title?: string;
  category?: string;
  analysis?: ObjectAnalysis;
}

async function resolveSubject(
  userId: string | null,
  body: ResearchBody,
): Promise<{ analysisId: string | null; title: string; category: string }> {
  if (body.analysisId) {
    if (!userId) {
      throw new AppError(
        401,
        "AUTH_REQUIRED",
        "Entre na sua conta para pesquisar preços de uma análise salva.",
      );
    }
    if (!/^[0-9a-f-]{36}$/i.test(body.analysisId)) {
      throw new AppError(400, "INVALID_ID", "Identificador de análise inválido.");
    }

    const admin = getSupabaseAdmin();
    const { data, error } = await admin
      .from("analyses")
      .select("id,title,category")
      .eq("id", body.analysisId)
      .eq("user_id", userId)
      .maybeSingle();

    if (error) {
      throw new AppError(502, "ANALYSIS_READ_FAILED", "Não foi possível carregar a análise.");
    }
    if (!data) {
      throw new AppError(404, "ANALYSIS_NOT_FOUND", "Análise não encontrada.");
    }

    return {
      analysisId: data.id as string,
      title: String(data.title ?? ""),
      category: String(data.category ?? ""),
    };
  }

  const analysis = body.analysis;
  const title =
    cleanString(body.title, 160) || cleanString(analysis?.nome, 160);
  if (!title) {
    throw new AppError(
      400,
      "MISSING_OBJECT",
      "Informe o nome do objeto para pesquisar preços.",
    );
  }

  return {
    analysisId: null,
    title,
    category:
      cleanString(body.category, 120) || cleanString(analysis?.categoria, 120),
  };
}

async function persistSearch(
  userId: string,
  analysisId: string,
  result: PriceSearchResult,
): Promise<void> {
  const admin = getSupabaseAdmin();

  const { data: search, error } = await admin
    .from("price_searches")
    .insert({
      analysis_id: analysisId,
      user_id: userId,
      query: result.query,
      provider: result.provider,
      status: result.status,
      result_count: result.offers.length,
      message: result.message ?? null,
      raw: { sources: result.sources } satisfies { sources: SourceReference[] },
    })
    .select("id")
    .single();

  if (error || !search) {
    console.warn("[research] Não foi possível salvar a consulta de preço:", error?.message);
    return;
  }

  if (result.offers.length === 0) return;

  const { error: offersError } = await admin.from("price_offers").insert(
    result.offers.map((offer) => ({
      search_id: search.id,
      title: offer.title,
      store: offer.store,
      price: offer.price,
      currency: offer.currency,
      condition: offer.condition,
      availability: offer.availability,
      url: offer.url,
      source: offer.source,
      snippet: offer.snippet ?? null,
      observed_at: offer.observedAt,
    })),
  );

  if (offersError) {
    console.warn("[research] Não foi possível salvar as ofertas:", offersError.message);
  }
}

export async function research(
  req: AuthenticatedRequest,
  res: Response,
): Promise<void> {
  if (typeof req.body !== "object" || req.body === null) {
    throw new AppError(400, "INVALID_BODY", "Requisição inválida.");
  }

  const body = req.body as ResearchBody;
  if (body.analysisId && !/^[0-9a-f-]{36}$/i.test(body.analysisId)) {
    throw new AppError(400, "INVALID_ID", "Identificador de análise inválido.");
  }

  const userId = req.userId ?? null;
  const subject = await resolveSubject(userId, body);

  let result: PriceSearchResult;
  try {
    result = await researchPrices(subject.title, subject.category);
  } catch (error) {
    const message =
      error instanceof AppError
        ? error.message
        : "A pesquisa de preços falhou. Tente novamente em instantes.";
    result = {
      status: "error",
      query: subject.title,
      provider: "indisponivel",
      searchedAt: new Date().toISOString(),
      offers: [],
      comparison: null,
      sources: [],
      message,
    };
  }

  if (subject.analysisId && userId) {
    await persistSearch(userId, subject.analysisId, result);
  }

  res.setHeader("Cache-Control", "no-store");
  res.json(result);
}
