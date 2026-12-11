import { FilesetResolver, ObjectDetector } from "@mediapipe/tasks-vision";
import type { ObjectDetectorResult } from "@mediapipe/tasks-vision";
import type { BoundingBox, RawDetection } from "../types";

const baseUrl = import.meta.env.BASE_URL;
const WASM_PATH = `${baseUrl}mediapipe/wasm`;
const MODEL_PATH = `${baseUrl}models/efficientdet_lite0.tflite`;

let videoDetectorPromise: Promise<ObjectDetector> | null = null;
let imageDetectorPromise: Promise<ObjectDetector> | null = null;
let filesetPromise: ReturnType<typeof FilesetResolver.forVisionTasks> | null = null;

function getFileset() {
  if (!filesetPromise) {
    filesetPromise = FilesetResolver.forVisionTasks(WASM_PATH);
  }
  return filesetPromise;
}

async function createDetector(
  runningMode: "IMAGE" | "VIDEO",
): Promise<ObjectDetector> {
  const vision = await getFileset();

  const options = {
    baseOptions: {
      modelAssetPath: MODEL_PATH,
      delegate: "GPU" as const,
    },
    runningMode,
    // Mantém recall para o slider funcionar; o filtro real acontece por classe no app.
    scoreThreshold: 0.1,
    maxResults: 16,
  };

  try {
    return await ObjectDetector.createFromOptions(vision, options);
  } catch (gpuError) {
    console.warn(
      "[detection] GPU indisponível; tentando processamento por CPU.",
      gpuError,
    );
    try {
      return await ObjectDetector.createFromOptions(vision, {
        ...options,
        baseOptions: { ...options.baseOptions, delegate: "CPU" },
      });
    } catch (cpuError) {
      console.error("[detection] Falha ao criar detector:", cpuError);
      throw new Error(
        "Não foi possível carregar o modelo de detecção. Confirme se o site foi iniciado com `npm run setup` e recarregue a página.",
      );
    }
  }
}

export function loadVideoDetector(): Promise<ObjectDetector> {
  if (!videoDetectorPromise) {
    videoDetectorPromise = createDetector("VIDEO").catch((error) => {
      videoDetectorPromise = null;
      throw error;
    });
  }
  return videoDetectorPromise;
}

export function loadImageDetector(): Promise<ObjectDetector> {
  if (!imageDetectorPromise) {
    imageDetectorPromise = createDetector("IMAGE").catch((error) => {
      imageDetectorPromise = null;
      throw error;
    });
  }
  return imageDetectorPromise;
}

function overlapRatio(a: BoundingBox, b: BoundingBox): number {
  const left = Math.max(a.originX, b.originX);
  const top = Math.max(a.originY, b.originY);
  const right = Math.min(a.originX + a.width, b.originX + b.width);
  const bottom = Math.min(a.originY + a.height, b.originY + b.height);
  const intersection = Math.max(0, right - left) * Math.max(0, bottom - top);
  if (intersection <= 0) return 0;

  const union = a.width * a.height + b.width * b.height - intersection;
  return union > 0 ? intersection / union : 0;
}

function containmentRatio(inner: BoundingBox, outer: BoundingBox): number {
  const left = Math.max(inner.originX, outer.originX);
  const top = Math.max(inner.originY, outer.originY);
  const right = Math.min(inner.originX + inner.width, outer.originX + outer.width);
  const bottom = Math.min(inner.originY + inner.height, outer.originY + outer.height);
  const intersection = Math.max(0, right - left) * Math.max(0, bottom - top);
  const innerArea = Math.max(1, inner.width * inner.height);
  return intersection / innerArea;
}

const SMALL_OBJECT_LABELS = new Set([
  "remote",
  "cell phone",
  "mouse",
  "keyboard",
  "book",
  "cup",
  "bottle",
  "scissors",
  "toothbrush",
]);

// Remove duplicadas e conflitos óbvios (ex.: "person" engolindo um objeto pequeno).
export function suppressOverlappingDetections(
  detections: RawDetection[],
): RawDetection[] {
  const sorted = [...detections].sort((a, b) => b.score - a.score);
  const kept: RawDetection[] = [];

  for (const detection of sorted) {
    const duplicate = kept.some(
      (item) =>
        item.label === detection.label &&
        overlapRatio(item.box, detection.box) > 0.55,
    );
    if (duplicate) continue;

    // Se um "person" muito grande cobre quase todo um objeto pequeno com score parecido/menor,
    // preferimos o objeto pequeno (caso típico: controle/celular pequeno no contexto da pessoa).
    const personConflict =
      detection.label === "person" &&
      kept.some((item) => {
        if (!SMALL_OBJECT_LABELS.has(item.label)) return false;
        const containment = containmentRatio(item.box, detection.box);
        const personArea = detection.box.width * detection.box.height;
        const itemArea = item.box.width * item.box.height;
        const muchBigger = personArea > itemArea * 2.2;
        return muchBigger && containment > 0.72 && item.score >= detection.score - 0.18;
      });
    if (personConflict) continue;

    // Se já existe person forte cobrindo este pequeno objeto com pouca evidência, descarte o pequeno.
    const swallowedSmallObject =
      SMALL_OBJECT_LABELS.has(detection.label) &&
      kept.some((item) => {
        if (item.label !== "person") return false;
        const containment = containmentRatio(detection.box, item.box);
        const personArea = item.box.width * item.box.height;
        const itemArea = detection.box.width * detection.box.height;
        const muchBigger = personArea > itemArea * 2.5;
        return muchBigger && containment > 0.8 && detection.score < item.score - 0.05;
      });
    if (swallowedSmallObject) continue;

    kept.push(detection);
  }

  return kept.slice(0, 12);
}

export function resultToRawDetections(result: ObjectDetectorResult): RawDetection[] {
  const detections = result.detections
    .map((detection) => {
      const box = detection.boundingBox;
      const category = detection.categories.reduce<{
        score: number;
        label: string;
      } | null>((best, current) => {
        if (!best || current.score > best.score) {
          return {
            score: current.score,
            label: current.categoryName || current.displayName || "objeto",
          };
        }
        return best;
      }, null);

      if (!box || !category) return null;
      if (box.width < 10 || box.height < 10) return null;

      return {
        label: category.label.trim().toLowerCase(),
        score: category.score,
        box: {
          originX: box.originX,
          originY: box.originY,
          width: box.width,
          height: box.height,
        },
      } satisfies RawDetection;
    })
    .filter((item): item is RawDetection => item !== null);

  return suppressOverlappingDetections(detections);
}

export async function detectObjectsInImage(
  image: HTMLImageElement,
): Promise<RawDetection[]> {
  const detector = await loadImageDetector();
  const result = detector.detect(image);
  return resultToRawDetections(result);
}

export function resetDetectionService(): void {
  void videoDetectorPromise?.then((detector) => detector.close()).catch(() => undefined);
  void imageDetectorPromise?.then((detector) => detector.close()).catch(() => undefined);
  videoDetectorPromise = null;
  imageDetectorPromise = null;
  filesetPromise = null;
}
