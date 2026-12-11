import { config } from "../config";
import { AppError } from "./AppError";

const DATA_URL_PATTERN =
  /^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/]+={0,2})$/;

export interface ValidatedImage {
  dataUrl: string;
  mimeType: "image/jpeg" | "image/png" | "image/webp";
  byteLength: number;
}

function detectMimeType(buffer: Buffer): string | null {
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return "image/jpeg";
  }

  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return "image/png";
  }

  if (
    buffer.length >= 12 &&
    buffer.toString("ascii", 0, 4) === "RIFF" &&
    buffer.toString("ascii", 8, 12) === "WEBP"
  ) {
    return "image/webp";
  }

  return null;
}

export function validateImageDataUrl(value: unknown): ValidatedImage {
  if (typeof value !== "string" || value.length < 64) {
    throw new AppError(400, "INVALID_IMAGE", "Envie uma imagem válida para análise.");
  }

  if (value.length > 8 * 1024 * 1024) {
    throw new AppError(
      413,
      "IMAGE_TOO_LARGE",
      "A imagem é grande demais. O limite é de 5 MB após a compressão.",
    );
  }

  const match = DATA_URL_PATTERN.exec(value);
  if (!match) {
    throw new AppError(
      400,
      "INVALID_IMAGE_FORMAT",
      "Formato não suportado. Envie uma imagem JPEG, PNG ou WebP.",
    );
  }

  const declaredMime = match[1] === "image/jpg" ? "image/jpeg" : match[1];
  const base64 = match[2];
  const buffer = Buffer.from(base64, "base64");

  if (buffer.byteLength === 0) {
    throw new AppError(400, "INVALID_IMAGE", "A imagem enviada está vazia.");
  }

  if (buffer.byteLength > config.maxImageBytes) {
    throw new AppError(
      413,
      "IMAGE_TOO_LARGE",
      "A imagem excede o limite de 5 MB. Comprima a imagem e tente novamente.",
    );
  }

  const actualMime = detectMimeType(buffer.subarray(0, 64));
  if (!actualMime || actualMime !== declaredMime) {
    throw new AppError(
      400,
      "INVALID_IMAGE_CONTENT",
      "O conteúdo do arquivo não corresponde a uma imagem JPEG, PNG ou WebP válida.",
    );
  }

  return {
    dataUrl: `data:${actualMime};base64,${base64}`,
    mimeType: actualMime as ValidatedImage["mimeType"],
    byteLength: buffer.byteLength,
  };
}

export function validateAnalysisRequest(body: unknown): {
  kind: "object" | "scene";
  image: ValidatedImage;
  contextImage?: ValidatedImage;
  detection?: { label: string; score: number };
  correction?: string;
} {
  if (typeof body !== "object" || body === null) {
    throw new AppError(400, "INVALID_BODY", "Requisição inválida.");
  }

  const record = body as Record<string, unknown>;
  const kind = record.kind;
  if (kind !== "object" && kind !== "scene") {
    throw new AppError(400, "INVALID_KIND", "Tipo de análise inválido.");
  }

  const image = validateImageDataUrl(record.image);
  const contextImage =
    typeof record.contextImage === "string" && record.contextImage.length > 64
      ? validateImageDataUrl(record.contextImage)
      : undefined;

  let detection: { label: string; score: number } | undefined;
  if (kind === "object" && record.detection !== undefined) {
    if (typeof record.detection !== "object" || record.detection === null) {
      throw new AppError(400, "INVALID_DETECTION", "Dados do detector inválidos.");
    }
    const rawDetection = record.detection as Record<string, unknown>;
    const label =
      typeof rawDetection.label === "string"
        ? rawDetection.label.trim().slice(0, 80)
        : "";
    const score = Number(rawDetection.score);

    if (label) {
      detection = {
        label,
        score: Number.isFinite(score) ? Math.min(1, Math.max(0, score)) : 0,
      };
    }
  }

  const correction =
    typeof record.correction === "string" && record.correction.trim()
      ? record.correction.replace(/\s+/g, " ").trim().slice(0, 120)
      : undefined;

  return { kind, image, contextImage, detection, correction };
}
