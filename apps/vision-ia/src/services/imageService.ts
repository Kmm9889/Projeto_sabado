import type { BoundingBox } from "../types";

const MAX_FILE_BYTES = 20 * 1024 * 1024;
const MAX_PROCESSED_BYTES = 4.2 * 1024 * 1024;

export class ImageProcessingError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ImageProcessingError";
  }
}

export function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.decoding = "async";
    image.onload = () => resolve(image);
    image.onerror = () =>
      reject(new ImageProcessingError("Não foi possível abrir esta imagem."));
    image.src = src;
  });
}

function scaleToFit(
  width: number,
  height: number,
  maxDimension: number,
): { width: number; height: number } {
  const largest = Math.max(width, height);
  if (largest <= maxDimension) {
    return { width, height };
  }
  const ratio = maxDimension / largest;
  return {
    width: Math.max(1, Math.round(width * ratio)),
    height: Math.max(1, Math.round(height * ratio)),
  };
}

export function dataUrlByteLength(dataUrl: string): number {
  const commaIndex = dataUrl.indexOf(",");
  if (commaIndex < 0) return 0;
  const base64 = dataUrl.slice(commaIndex + 1);
  const padding = base64.endsWith("==") ? 2 : base64.endsWith("=") ? 1 : 0;
  return Math.floor((base64.length * 3) / 4) - padding;
}

function canvasToJpeg(canvas: HTMLCanvasElement, quality: number): string {
  return canvas.toDataURL("image/jpeg", quality);
}

export function renderToDataUrl(
  source: CanvasImageSource,
  sourceWidth: number,
  sourceHeight: number,
  outputWidth: number,
  outputHeight: number,
  quality = 0.85,
): string {
  if (sourceWidth <= 0 || sourceHeight <= 0) {
    throw new ImageProcessingError("A imagem ainda não está pronta.");
  }

  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(outputWidth));
  canvas.height = Math.max(1, Math.round(outputHeight));
  const context = canvas.getContext("2d");
  if (!context) {
    throw new ImageProcessingError("Seu navegador não conseguiu processar a imagem.");
  }

  context.fillStyle = "#EAF4FF";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = "high";
  context.drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvasToJpeg(canvas, quality);
}

export async function processUploadedFile(file: File): Promise<{
  src: string;
  width: number;
  height: number;
  fileName: string;
}> {
  if (!file.type.startsWith("image/")) {
    throw new ImageProcessingError("Selecione um arquivo de imagem.");
  }

  if (file.type === "image/svg+xml") {
    throw new ImageProcessingError("Imagens SVG não são suportadas. Use JPG, PNG ou WebP.");
  }

  if (file.size > MAX_FILE_BYTES) {
    throw new ImageProcessingError(
      "A imagem é maior que 20 MB. Escolha um arquivo menor.",
    );
  }

  const objectUrl = URL.createObjectURL(file);

  try {
    const image = await loadImageElement(objectUrl);
    if (image.naturalWidth < 64 || image.naturalHeight < 64) {
      throw new ImageProcessingError("A imagem é pequena demais para ser analisada.");
    }

    if (image.naturalWidth * image.naturalHeight > 40_000_000) {
      throw new ImageProcessingError("A resolução desta imagem é grande demais.");
    }

    let maxDimension = 1600;
    let quality = 0.85;
    let scaled = scaleToFit(image.naturalWidth, image.naturalHeight, maxDimension);
    let src = renderToDataUrl(
      image,
      image.naturalWidth,
      image.naturalHeight,
      scaled.width,
      scaled.height,
      quality,
    );

    if (dataUrlByteLength(src) > MAX_PROCESSED_BYTES) {
      maxDimension = 1280;
      quality = 0.76;
      scaled = scaleToFit(image.naturalWidth, image.naturalHeight, maxDimension);
      src = renderToDataUrl(
        image,
        image.naturalWidth,
        image.naturalHeight,
        scaled.width,
        scaled.height,
        quality,
      );
    }

    if (dataUrlByteLength(src) > MAX_PROCESSED_BYTES) {
      throw new ImageProcessingError(
        "Não foi possível comprimir a imagem o suficiente. Tente outra foto.",
      );
    }

    return {
      src,
      width: scaled.width,
      height: scaled.height,
      fileName: file.name.replace(/\.[^.]+$/, "") || "imagem",
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function isVideoReady(video: HTMLVideoElement | null): video is HTMLVideoElement {
  return Boolean(video && video.readyState >= 2 && video.videoWidth > 0 && video.videoHeight > 0);
}

export function isImageReady(image: HTMLImageElement | null): image is HTMLImageElement {
  return Boolean(image && image.complete && image.naturalWidth > 0);
}

export function captureVideoFrame(
  video: HTMLVideoElement,
  maxDimension = 1280,
  quality = 0.84,
): string {
  if (!isVideoReady(video)) {
    throw new ImageProcessingError("A câmera ainda não está pronta para capturar.");
  }

  const target = scaleToFit(video.videoWidth, video.videoHeight, maxDimension);
  return renderToDataUrl(
    video,
    video.videoWidth,
    video.videoHeight,
    target.width,
    target.height,
    quality,
  );
}

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.min(maximum, Math.max(minimum, value));
}

export interface CropOptions {
  paddingRatio?: number;
  maxDimension?: number;
  quality?: number;
  minDimension?: number;
}

export function captureSubjectCrop(
  source: HTMLVideoElement | HTMLImageElement,
  box: BoundingBox,
  options: CropOptions = {},
): string {
  const isVideo = source instanceof HTMLVideoElement;
  const naturalWidth = isVideo ? source.videoWidth : source.naturalWidth;
  const naturalHeight = isVideo ? source.videoHeight : source.naturalHeight;

  if (naturalWidth <= 0 || naturalHeight <= 0) {
    throw new ImageProcessingError("A fonte da imagem ainda não está pronta.");
  }

  const { paddingRatio = 0.22, maxDimension = 1024, quality = 0.88, minDimension = 240 } =
    options;

  const padding = Math.max(
    12,
    Math.max(Math.abs(box.width), Math.abs(box.height)) * paddingRatio,
  );

  let x = clamp(box.originX - padding, 0, naturalWidth - 1);
  let y = clamp(box.originY - padding, 0, naturalHeight - 1);
  let width = clamp(box.width + padding * 2, 1, naturalWidth - x);
  let height = clamp(box.height + padding * 2, 1, naturalHeight - y);

  if (width < minDimension || height < minDimension) {
    const expandX = Math.max(0, (minDimension - width) / 2);
    const expandY = Math.max(0, (minDimension - height) / 2);
    const newX = clamp(x - expandX, 0, naturalWidth - 1);
    const newY = clamp(y - expandY, 0, naturalHeight - 1);
    width = clamp(width + expandX * 2, 1, naturalWidth - newX);
    height = clamp(height + expandY * 2, 1, naturalHeight - newY);
    x = newX;
    y = newY;
  }

  let outputScale = Math.min(1, maxDimension / Math.max(width, height));
  let outputWidth = Math.round(width * outputScale);
  let outputHeight = Math.round(height * outputScale);

  if (Math.min(outputWidth, outputHeight) < 200) {
    const upscale = Math.min(
      2.4,
      200 / Math.max(1, Math.min(outputWidth, outputHeight)),
      maxDimension / Math.max(outputWidth, outputHeight),
    );
    outputWidth = Math.round(outputWidth * upscale);
    outputHeight = Math.round(outputHeight * upscale);
  }

  const canvas = document.createElement("canvas");
  canvas.width = clamp(outputWidth, 1, maxDimension);
  canvas.height = clamp(outputHeight, 1, maxDimension);
  const context = canvas.getContext("2d");
  if (!context) {
    throw new ImageProcessingError("Seu navegador não conseguiu recortar a imagem.");
  }

  context.fillStyle = "#EAF4FF";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = "high";
  const sx = x;
  const sy = y;
  const sw = width;
  const sh = height;
  context.drawImage(source, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
  return canvasToJpeg(canvas, quality);
}

export async function createStorageImage(
  sourceDataUrl: string,
  maxDimension = 720,
  quality = 0.76,
): Promise<string> {
  const image = await loadImageElement(sourceDataUrl);
  const target = scaleToFit(image.naturalWidth, image.naturalHeight, maxDimension);
  return renderToDataUrl(
    image,
    image.naturalWidth,
    image.naturalHeight,
    target.width,
    target.height,
    quality,
  );
}

export function downloadDataUrl(dataUrl: string, filename: string): void {
  const link = document.createElement("a");
  link.href = dataUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
}

export function timestampedFilename(prefix: string): string {
  const now = new Date();
  const stamp = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, "0"),
    String(now.getDate()).padStart(2, "0"),
    "-",
    String(now.getHours()).padStart(2, "0"),
    String(now.getMinutes()).padStart(2, "0"),
    String(now.getSeconds()).padStart(2, "0"),
  ].join("");
  return `${prefix}-${stamp}.jpg`;
}
