import { randomUUID } from "node:crypto";
import type { Response } from "express";
import type {
  ObjectAnalysis,
  SceneAnalysis,
  SourceReference,
  StoredAnalysisRecord,
} from "../../shared/analysis";
import { config } from "../config";
import {
  getUserId,
  type AuthenticatedRequest,
} from "../middleware/auth";
import {
  createSignedImageUrls,
  getSupabaseAdmin,
  removeAnalysisImage,
  storeAnalysisImage,
} from "../services/supabaseAdmin";
import { AppError } from "../utils/AppError";

interface AnalysisRow {
  id: string;
  user_id: string;
  kind: "object" | "scene";
  title: string;
  category: string | null;
  summary: string | null;
  image_path: string | null;
  confidence: number | string | null;
  model: string | null;
  analysis: ObjectAnalysis | SceneAnalysis;
  created_at: string;
}

function cleanString(value: unknown, max: number): string {
  return typeof value === "string"
    ? value.replace(/\s+/g, " ").trim().slice(0, max)
    : "";
}

function numericOrNull(value: unknown): number | null {
  const number = Number(value);
  return Number.isFinite(number) ? Math.min(1, Math.max(0, number)) : null;
}

function mapRecord(
  row: AnalysisRow,
  imageUrl: string | null,
  sources: SourceReference[] = [],
): StoredAnalysisRecord {
  const confidence = numericOrNull(row.confidence);
  return {
    id: row.id,
    kind: row.kind,
    title: row.title,
    category: row.category ?? "",
    summary: row.summary ?? "",
    imageUrl,
    confidence,
    model: row.model ?? "",
    analysis: row.analysis,
    createdAt: row.created_at,
    sources,
  };
}

function parseCreateBody(body: unknown): {
  kind: "object" | "scene";
  title: string;
  category: string;
  summary: string;
  confidence: number | null;
  model: string;
  analysis: ObjectAnalysis | SceneAnalysis;
  image: string | null;
} {
  if (typeof body !== "object" || body === null) {
    throw new AppError(400, "INVALID_BODY", "Dados da análise inválidos.");
  }

  const raw = body as Record<string, unknown>;
  if (raw.kind !== "object" && raw.kind !== "scene") {
    throw new AppError(400, "INVALID_KIND", "Tipo de análise inválido.");
  }

  if (typeof raw.analysis !== "object" || raw.analysis === null) {
    throw new AppError(400, "INVALID_ANALYSIS", "A análise enviada está vazia.");
  }

  const title =
    cleanString(raw.title, 160) ||
    (raw.kind === "object" ? "Objeto analisado" : "Cena analisada");

  const image =
    typeof raw.image === "string" &&
    raw.image.startsWith("data:image/") &&
    raw.image.length <= 8 * 1024 * 1024
      ? raw.image
      : null;

  return {
    kind: raw.kind,
    title,
    category: cleanString(raw.category, 120),
    summary: cleanString(raw.summary, 400),
    confidence: numericOrNull(raw.confidence),
    model: cleanString(raw.model, 120),
    analysis: raw.analysis as ObjectAnalysis | SceneAnalysis,
    image,
  };
}

export async function listAnalyses(
  req: AuthenticatedRequest,
  res: Response,
): Promise<void> {
  const userId = getUserId(req);
  const admin = getSupabaseAdmin();

  const { data, error } = await admin
    .from("analyses")
    .select(
      "id,user_id,kind,title,category,summary,image_path,confidence,model,analysis,created_at",
    )
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(120);

  if (error) {
    throw new AppError(502, "HISTORY_READ_FAILED", "Não foi possível carregar o histórico.");
  }

  const rows = (data ?? []) as AnalysisRow[];
  const signed = await createSignedImageUrls(
    rows.map((row) => row.image_path).filter((path): path is string => Boolean(path)),
  );

  res.setHeader("Cache-Control", "no-store");
  res.json({
    records: rows.map((row) =>
      mapRecord(row, row.image_path ? signed[row.image_path] ?? null : null),
    ),
  });
}

export async function createAnalysis(
  req: AuthenticatedRequest,
  res: Response,
): Promise<void> {
  const userId = getUserId(req);
  const body = parseCreateBody(req.body);
  const admin = getSupabaseAdmin();
  const id = randomUUID();

  let imagePath: string | null = null;
  if (body.image) {
    imagePath = await storeAnalysisImage(userId, id, body.image);
  }

  const { data, error } = await admin
    .from("analyses")
    .insert({
      id,
      user_id: userId,
      kind: body.kind,
      title: body.title,
      category: body.category || null,
      summary: body.summary || null,
      image_path: imagePath,
      confidence: body.confidence,
      model: body.model || null,
      analysis: body.analysis,
    })
    .select(
      "id,user_id,kind,title,category,summary,image_path,confidence,model,analysis,created_at",
    )
    .single();

  if (error || !data) {
    throw new AppError(
      502,
      "HISTORY_WRITE_FAILED",
      "A análise foi concluída, mas não pôde ser salva no histórico.",
    );
  }

  const signed = imagePath
    ? await createSignedImageUrls([imagePath])
    : {};

  res.status(201).json({
    record: mapRecord(
      data as AnalysisRow,
      imagePath ? signed[imagePath] ?? null : null,
    ),
  });
}

export async function deleteAnalysis(
  req: AuthenticatedRequest,
  res: Response,
): Promise<void> {
  const userId = getUserId(req);
  const id = String(req.params.id ?? "").trim();
  if (!/^[0-9a-f-]{36}$/i.test(id)) {
    throw new AppError(400, "INVALID_ID", "Identificador inválido.");
  }

  const admin = getSupabaseAdmin();
  const { data } = await admin
    .from("analyses")
    .select("image_path")
    .eq("id", id)
    .eq("user_id", userId)
    .maybeSingle();

  const imagePath =
    data && typeof data.image_path === "string" ? data.image_path : null;

  const { error } = await admin
    .from("analyses")
    .delete()
    .eq("id", id)
    .eq("user_id", userId);

  if (error) {
    throw new AppError(502, "HISTORY_DELETE_FAILED", "Não foi possível excluir a análise.");
  }

  if (imagePath) {
    await removeAnalysisImage(imagePath);
  }

  res.json({ ok: true, id });
}

export async function clearAnalyses(
  req: AuthenticatedRequest,
  res: Response,
): Promise<void> {
  const userId = getUserId(req);
  const admin = getSupabaseAdmin();

  const { data } = await admin
    .from("analyses")
    .select("image_path")
    .eq("user_id", userId);

  const paths = (data ?? [])
    .map((row) => (typeof row.image_path === "string" ? row.image_path : null))
    .filter((path): path is string => Boolean(path));

  const { error } = await admin.from("analyses").delete().eq("user_id", userId);
  if (error) {
    throw new AppError(502, "HISTORY_DELETE_FAILED", "Não foi possível limpar o histórico.");
  }

  await Promise.all(paths.map((path) => removeAnalysisImage(path)));
  res.json({ ok: true, removed: paths.length });
}

export async function getAnalysis(
  req: AuthenticatedRequest,
  res: Response,
): Promise<void> {
  const userId = getUserId(req);
  const id = String(req.params.id ?? "").trim();
  if (!/^[0-9a-f-]{36}$/i.test(id)) {
    throw new AppError(400, "INVALID_ID", "Identificador inválido.");
  }

  const admin = getSupabaseAdmin();
  const { data, error } = await admin
    .from("analyses")
    .select(
      "id,user_id,kind,title,category,summary,image_path,confidence,model,analysis,created_at",
    )
    .eq("id", id)
    .eq("user_id", userId)
    .maybeSingle();

  if (error) {
    throw new AppError(502, "HISTORY_READ_FAILED", "Não foi possível carregar a análise.");
  }
  if (!data) {
    throw new AppError(404, "HISTORY_NOT_FOUND", "Análise não encontrada.");
  }

  const row = data as AnalysisRow;
  const signed = row.image_path
    ? await createSignedImageUrls([row.image_path])
    : {};

  const { data: searchRows } = await admin
    .from("price_searches")
    .select("raw,created_at")
    .eq("analysis_id", id)
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(3);

  const sources: SourceReference[] = [];
  for (const search of searchRows ?? []) {
    const raw = search.raw as { sources?: SourceReference[] } | null;
    if (Array.isArray(raw?.sources)) {
      sources.push(...raw.sources);
    }
  }

  res.setHeader("Cache-Control", "no-store");
  res.json({
    record: mapRecord(
      row,
      row.image_path ? signed[row.image_path] ?? null : null,
      sources,
    ),
  });
}

export function historyCapabilities(): {
  configured: boolean;
  storageBucket: string;
} {
  return {
    configured: Boolean(config.supabaseUrl && config.supabaseServiceRoleKey),
    storageBucket: config.supabaseStorageBucket,
  };
}
