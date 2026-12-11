import { useEffect, useRef, useState, type RefObject } from "react";
import { confidenceThresholdFor, describeCocoLabel } from "../data/cocoLabels";
import {
  loadVideoDetector,
  resetDetectionService,
  resultToRawDetections,
} from "../services/detectionService";
import type {
  BoundingBox,
  Detection,
  DetectorStatus,
  RawDetection,
} from "../types";

interface TrackedDetection {
  id: number;
  label: string;
  score: number;
  box: BoundingBox;
  lastSeen: number;
  missed: number;
  createdAt: number;
  pendingLabel: string | null;
  pendingCount: number;
}

interface UseObjectDetectionOptions {
  videoRef: RefObject<HTMLVideoElement | null>;
  enabled: boolean;
  threshold: number;
}

interface UseObjectDetectionResult {
  detections: Detection[];
  status: DetectorStatus;
  error: string | null;
  fps: number;
  retry: () => void;
}

const DETECTION_INTERVAL_MS = 125;
const IOU_MATCH_THRESHOLD = 0.24;
const BOX_SMOOTHING = 0.55;
const SCORE_SMOOTHING = 0.6;
const MAX_MISSED_FRAMES = 3;

function intersectionOverUnion(a: BoundingBox, b: BoundingBox): number {
  const left = Math.max(a.originX, b.originX);
  const top = Math.max(a.originY, b.originY);
  const right = Math.min(a.originX + a.width, b.originX + b.width);
  const bottom = Math.min(a.originY + a.height, b.originY + b.height);
  const intersectionWidth = Math.max(0, right - left);
  const intersectionHeight = Math.max(0, bottom - top);
  const intersection = intersectionWidth * intersectionHeight;

  if (intersection <= 0) return 0;

  const union = a.width * a.height + b.width * b.height - intersection;
  return union > 0 ? intersection / union : 0;
}

function smoothBox(previous: BoundingBox, next: BoundingBox): BoundingBox {
  return {
    originX: previous.originX + (next.originX - previous.originX) * BOX_SMOOTHING,
    originY: previous.originY + (next.originY - previous.originY) * BOX_SMOOTHING,
    width: previous.width + (next.width - previous.width) * BOX_SMOOTHING,
    height: previous.height + (next.height - previous.height) * BOX_SMOOTHING,
  };
}

function materialize(
  tracks: TrackedDetection[],
  threshold: number,
): Detection[] {
  return tracks
    .filter((track) => track.score >= confidenceThresholdFor(track.label, threshold))
    .map((track) => {
      const info = describeCocoLabel(track.label);
      return {
        id: track.id,
        label: track.label,
        displayName: info.displayName,
        category: info.category,
        score: Math.round(track.score * 1000) / 1000,
        box: { ...track.box },
        firstSeen: track.createdAt,
      } satisfies Detection;
    })
    .sort((a, b) => b.box.width * b.box.height - a.box.width * a.box.height);
}

export function useObjectDetection({
  videoRef,
  enabled,
  threshold,
}: UseObjectDetectionOptions): UseObjectDetectionResult {
  const [status, setStatus] = useState<DetectorStatus>("loading");
  const [error, setError] = useState<string | null>(null);
  const [detections, setDetections] = useState<Detection[]>([]);
  const [fps, setFps] = useState(0);
  const [attempt, setAttempt] = useState(0);

  const detectorRef = useRef<Awaited<ReturnType<typeof loadVideoDetector>> | null>(
    null,
  );
  const tracksRef = useRef<TrackedDetection[]>([]);
  const nextIdRef = useRef(1);
  const lastTimestampRef = useRef(0);

  useEffect(() => {
    let cancelled = false;
    setStatus("loading");
    setError(null);

    loadVideoDetector()
      .then((detector) => {
        if (cancelled) return;
        detectorRef.current = detector;
        setStatus("ready");
      })
      .catch((loadError: unknown) => {
        if (cancelled) return;
        detectorRef.current = null;
        setStatus("error");
        setError(
          loadError instanceof Error
            ? loadError.message
            : "Não foi possível carregar o modelo de visão.",
        );
      });

    return () => {
      cancelled = true;
    };
  }, [attempt]);

  useEffect(() => {
    if (!enabled) {
      tracksRef.current = [];
      setDetections([]);
      setFps(0);
    }
  }, [enabled]);

  useEffect(() => {
    if (!enabled || status !== "ready") {
      return;
    }

    let cancelled = false;
    let timer: number | null = null;
    let consecutiveErrors = 0;
    let frameTimes: number[] = [];
    let lastFpsUpdate = performance.now();

    const updateTracks = (rawDetections: RawDetection[], now: number) => {
      const candidates = rawDetections
        .filter(
          (detection) =>
            detection.score >= confidenceThresholdFor(detection.label, threshold),
        )
        .sort((a, b) => b.score - a.score);

      const tracks = tracksRef.current;
      const usedTrackIds = new Set<number>();

      for (const candidate of candidates) {
        let bestTrack: TrackedDetection | null = null;
        let bestIou = IOU_MATCH_THRESHOLD;

        for (const track of tracks) {
          if (usedTrackIds.has(track.id)) continue;
          const iou = intersectionOverUnion(track.box, candidate.box);
          if (iou > bestIou) {
            bestIou = iou;
            bestTrack = track;
          }
        }

        if (bestTrack) {
          usedTrackIds.add(bestTrack.id);
          bestTrack.box = smoothBox(bestTrack.box, candidate.box);
          bestTrack.score =
            bestTrack.score + (candidate.score - bestTrack.score) * SCORE_SMOOTHING;
          bestTrack.lastSeen = now;
          bestTrack.missed = 0;

          if (bestTrack.label === candidate.label) {
            bestTrack.pendingLabel = null;
            bestTrack.pendingCount = 0;
          } else {
            // Evita trocar rótulo por um frame ruidoso (confusão comum: remote/cell phone/etc).
            const switchScore = candidate.score;
            const minSwitchScore = 0.45;
            if (switchScore < minSwitchScore) {
              // Ignora troca de baixa confiança.
            } else if (bestTrack.pendingLabel === candidate.label) {
              bestTrack.pendingCount += 1;
            } else {
              bestTrack.pendingLabel = candidate.label;
              bestTrack.pendingCount = 1;
            }

            if (bestTrack.pendingCount >= 4) {
              bestTrack.label = candidate.label;
              bestTrack.pendingLabel = null;
              bestTrack.pendingCount = 0;
            }
          }
        } else {
          tracks.push({
            id: nextIdRef.current++,
            label: candidate.label,
            score: candidate.score,
            box: { ...candidate.box },
            lastSeen: now,
            missed: 0,
            createdAt: now,
            pendingLabel: null,
            pendingCount: 0,
          });
        }
      }

      const activeTracks: TrackedDetection[] = [];
      for (const track of tracks) {
        if (usedTrackIds.has(track.id)) {
          activeTracks.push(track);
          continue;
        }

        track.missed += 1;
        if (track.missed <= MAX_MISSED_FRAMES) {
          track.score *= 0.9;
          activeTracks.push(track);
        }
      }

      tracksRef.current = activeTracks;
      setDetections(materialize(activeTracks, threshold));
    };

    const step = () => {
      if (cancelled) return;

      const video = videoRef.current;
      const now = performance.now();

      if (
        document.hidden ||
        !video ||
        video.readyState < 2 ||
        video.videoWidth === 0 ||
        video.videoHeight === 0
      ) {
        timer = window.setTimeout(step, 250);
        return;
      }

      const detector = detectorRef.current;
      if (!detector) {
        timer = window.setTimeout(step, 250);
        return;
      }

      try {
        lastTimestampRef.current = Math.max(now, lastTimestampRef.current + 1);
        const result = detector.detectForVideo(video, lastTimestampRef.current);
        const finishedAt = performance.now();
        updateTracks(resultToRawDetections(result), finishedAt);

        consecutiveErrors = 0;
        frameTimes.push(finishedAt);
        if (finishedAt - lastFpsUpdate >= 900) {
          frameTimes = frameTimes.filter((time) => time > finishedAt - 2000);
          const elapsedSeconds = Math.max(1, (finishedAt - lastFpsUpdate) / 1000);
          setFps(Math.round((frameTimes.length / elapsedSeconds) * 10) / 10);
          lastFpsUpdate = finishedAt;
        }
      } catch (detectionError) {
        consecutiveErrors += 1;
        console.warn("[detection] Erro ao processar quadro:", detectionError);
        if (consecutiveErrors >= 5) {
          setStatus("error");
          setError(
            "A detecção parou de responder. Recarregue o modelo e tente novamente.",
          );
          return;
        }
      }

      timer = window.setTimeout(step, DETECTION_INTERVAL_MS);
    };

    step();

    return () => {
      cancelled = true;
      if (timer !== null) {
        window.clearTimeout(timer);
      }
    };
  }, [enabled, status, threshold, videoRef]);

  useEffect(() => {
    if (status !== "ready") return;
    setDetections(materialize(tracksRef.current, threshold));
  }, [threshold, status]);

  const retry = () => {
    resetDetectionService();
    detectorRef.current = null;
    tracksRef.current = [];
    setDetections([]);
    setFps(0);
    setAttempt((current) => current + 1);
  };

  return { detections, status, error, fps, retry };
}
