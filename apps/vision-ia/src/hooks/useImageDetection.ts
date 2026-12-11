import { useCallback, useEffect, useMemo, useState, type RefObject } from "react";
import { confidenceThresholdFor, describeCocoLabel } from "../data/cocoLabels";
import {
  loadImageDetector,
  resultToRawDetections,
} from "../services/detectionService";
import type { Detection, DetectorStatus } from "../types";

interface UseImageDetectionOptions {
  imageRef: RefObject<HTMLImageElement | null>;
  imageKey: string | null;
  enabled: boolean;
  threshold: number;
}

interface UseImageDetectionResult {
  detections: Detection[];
  status: DetectorStatus;
  error: string | null;
  retry: () => void;
}

export function useImageDetection({
  imageRef,
  imageKey,
  enabled,
  threshold,
}: UseImageDetectionOptions): UseImageDetectionResult {
  const [allDetections, setAllDetections] = useState<Detection[]>([]);
  const [status, setStatus] = useState<DetectorStatus>("loading");
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!enabled || !imageKey) {
      setAllDetections([]);
      return;
    }

    let cancelled = false;
    setStatus("loading");
    setError(null);
    setAllDetections([]);

    loadImageDetector()
      .then((detector) => {
        if (cancelled) return;
        const image = imageRef.current;
        if (!image || image.naturalWidth < 2) {
          throw new Error("A imagem ainda não terminou de carregar.");
        }

        const raw = resultToRawDetections(detector.detect(image));
        const now = Date.now();
        const mapped = raw
          .map((detection, index) => {
            const info = describeCocoLabel(detection.label);
            return {
              id: index + 1,
              label: detection.label,
              displayName: info.displayName,
              category: info.category,
              score: Math.round(detection.score * 1000) / 1000,
              box: detection.box,
              firstSeen: now,
            } satisfies Detection;
          })
          .sort((a, b) => b.score - a.score);

        if (cancelled) return;
        setAllDetections(mapped);
        setStatus("ready");
      })
      .catch((loadError: unknown) => {
        if (cancelled) return;
        setStatus("error");
        setError(
          loadError instanceof Error
            ? loadError.message
            : "Não foi possível analisar a imagem localmente.",
        );
      });

    return () => {
      cancelled = true;
    };
  }, [attempt, enabled, imageKey, imageRef]);

  const detections = useMemo(
    () =>
      allDetections.filter(
        (detection) =>
          detection.score >= confidenceThresholdFor(detection.label, threshold),
      ),
    [allDetections, threshold],
  );

  const retry = useCallback(() => {
    setAttempt((current) => current + 1);
  }, []);

  return { detections, status, error, retry };
}
