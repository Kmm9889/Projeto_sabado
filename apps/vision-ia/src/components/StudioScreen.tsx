import {
  Camera,
  CameraOff,
  CircleAlert,
  Crosshair,
  Download,
  History,
  ImagePlus,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RefreshCw,
  ScanSearch,
  Settings2,
  Sparkles,
  SwitchCamera,
  UserRound,
  X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type {
  AiHealthState,
  AiRequestState,
  CapturedSubject,
  Detection,
  HistoryRecord,
  HistoryRecordInput,
  ObjectAnalysis,
  SceneAnalysis,
  SceneView,
  Settings,
  UploadedImage,
} from "../types";
import { useCamera } from "../hooks/useCamera";
import { useImageDetection } from "../hooks/useImageDetection";
import { useObjectDetection } from "../hooks/useObjectDetection";
import { AnalysisPanel, type PanelTab } from "../components/AnalysisPanel";
import { ObjectOverlay } from "../components/ObjectOverlay";
import {
  RevealScreen,
  type RevealData,
  type RevealSection,
} from "../components/RevealScreen";
import {
  analyzeObjectImage,
  analyzeSceneImage,
  getAnalysisErrorMessage,
  isAbortError,
} from "../services/aiService";
import {
  captureSubjectCrop,
  captureVideoFrame,
  createStorageImage,
  downloadDataUrl,
  isVideoReady,
  timestampedFilename,
} from "../services/imageService";
import {
  formatScore,
  objectAnalysisToText,
  sceneAnalysisToText,
  truncate,
} from "../utils/format";
import "./StudioScreen.css";

type Notify = (
  type: "success" | "error" | "info",
  title: string,
  description?: string,
) => void;

interface StudioScreenProps {
  autoStartCamera: boolean;
  uploadedImage: UploadedImage | null;
  onRequestUpload: () => void;
  onClearUploadedImage: () => void;
  health: AiHealthState;
  refreshHealth: () => void;
  settings: Settings;
  onAddHistory: (input: HistoryRecordInput) => Promise<HistoryRecord | null>;
  cloudAvailable: boolean;
  historyCount: number;
  onOpenAuth: () => void;
  onOpenHistory: () => void;
  notify: Notify;
  onOpenSettings: () => void;
}

interface StillFrame {
  src: string;
  createdAt: number;
}

interface StageDimensions {
  width: number;
  height: number;
}

type RevealSeed = Omit<RevealData, "sections" | "state" | "meta" | "analysisText">;
type RevealSeedInput = Omit<RevealSeed, "phase">;

function revealSections(entries: Array<[string, string]>): RevealSection[] {
  return entries
    .filter(([, text]) => Boolean(text && text.trim()))
    .slice(0, 8)
    .map(([label, text]) => ({ label, text: text.trim() }));
}

function objectRevealSections(analysis: ObjectAnalysis): RevealSection[] {
  return revealSections([
    ["Visão geral", analysis.descricao],
    ["Para que serve", analysis.funcao],
    ["Como funciona", analysis.comoFunciona],
    ["Características", analysis.caracteristicas.join(" · ")],
    ["Materiais", analysis.materiais.join(" · ")],
    ["Componentes", analysis.componentes.join(" · ")],
    ["Aplicações", analysis.aplicacoes.join(" · ")],
    ["Curiosidades", analysis.curiosidades.join(" · ")],
  ]);
}

function sceneRevealSections(analysis: SceneAnalysis): RevealSection[] {
  return revealSections([
    ["Resumo", analysis.resumo],
    ["Objetos em destaque", analysis.objetos.map((object) => object.nome).join(" · ")],
    ["Contexto", analysis.contexto],
    ["Curiosidades", analysis.curiosidades.join(" · ")],
  ]);
}

function revealElapsed(elapsedMs: number): string {
  return elapsedMs < 1000
    ? `${elapsedMs} ms`
    : `${(elapsedMs / 1000).toFixed(1)} s`;
}

export function StudioScreen({
  autoStartCamera,
  uploadedImage,
  onRequestUpload,
  onClearUploadedImage,
  health,
  refreshHealth,
  settings,
  onAddHistory,
  cloudAvailable,
  historyCount,
  onOpenAuth,
  onOpenHistory,
  notify,
  onOpenSettings,
}: StudioScreenProps) {
  const camera = useCamera();
  const cameraActive = camera.status === "active";
  const uploadedSrc = uploadedImage?.src ?? null;

  const stageRef = useRef<HTMLDivElement>(null);
  const stageImageRef = useRef<HTMLImageElement>(null);
  const objectAbortRef = useRef<AbortController | null>(null);
  const sceneAbortRef = useRef<AbortController | null>(null);
  const autoStartedRef = useRef(false);
  const openedStaticRef = useRef<string | null>(null);

  const [detectionEnabled, setDetectionEnabled] = useState(true);
  const [still, setStill] = useState<StillFrame | null>(null);
  const [stageImageReady, setStageImageReady] = useState(false);
  const [stageDimensions, setStageDimensions] = useState<StageDimensions>({
    width: 0,
    height: 0,
  });
  const [selected, setSelected] = useState<CapturedSubject | null>(null);
  const [selectedDetectionId, setSelectedDetectionId] = useState<number | null>(null);
  const [objectState, setObjectState] = useState<AiRequestState<ObjectAnalysis>>({
    status: "idle",
  });
  const [scene, setScene] = useState<SceneView | null>(null);
  const [panelTab, setPanelTab] = useState<PanelTab>("detections");
  const [sheetOpen, setSheetOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [revealSeed, setRevealSeed] = useState<RevealSeed | null>(null);
  const [objectRecordId, setObjectRecordId] = useState<string | null>(null);
  const [sceneRecordId, setSceneRecordId] = useState<string | null>(null);
  const revealTimerRef = useRef<number | null>(null);

  const closeReveal = useCallback(() => {
    if (revealTimerRef.current !== null) {
      window.clearTimeout(revealTimerRef.current);
      revealTimerRef.current = null;
    }
    setRevealSeed(null);
  }, []);

  const scheduleReveal = useCallback(
    (seed: RevealSeedInput, onReveal?: () => void) => {
      if (revealTimerRef.current !== null) {
        window.clearTimeout(revealTimerRef.current);
      }
      setRevealSeed({ ...seed, phase: "capturing" });
      revealTimerRef.current = window.setTimeout(() => {
        revealTimerRef.current = null;
        setRevealSeed((current) => (current ? { ...current, phase: "reveal" } : current));
        onReveal?.();
      }, 320);
    },
    [],
  );

  const staticMode = Boolean(uploadedSrc || still);
  const staticKey = uploadedSrc ?? still?.src ?? null;
  const detectionVideoEnabled =
    cameraActive && detectionEnabled && !staticMode;

  const cameraDetection = useObjectDetection({
    videoRef: camera.videoRef,
    enabled: detectionVideoEnabled,
    threshold: settings.confidenceThreshold,
  });

  const imageDetection = useImageDetection({
    imageRef: stageImageRef,
    imageKey: staticKey,
    enabled: Boolean(staticKey) && stageImageReady,
    threshold: settings.confidenceThreshold,
  });

  const detections = staticMode ? imageDetection.detections : cameraDetection.detections;
  const detectorStatus = staticMode ? imageDetection.status : cameraDetection.status;
  const detectorError = staticMode ? imageDetection.error : cameraDetection.error;
  const fps = staticMode ? 0 : cameraDetection.fps;
  const sourceActive = staticMode ? stageImageReady : cameraActive;
  const canAnalyzeScene = Boolean(staticKey && stageImageReady) || cameraActive;

  const sourceLabel = uploadedSrc
    ? "Imagem enviada"
    : still
      ? "Quadro capturado"
      : cameraActive
        ? detectionEnabled
          ? "Câmera ao vivo"
          : "Detecção pausada"
        : "Câmera inativa";

  const showOverlay =
    settings.showBoxes &&
    detections.length > 0 &&
    (staticMode ? stageImageReady : cameraActive);

  const revealView = useMemo<RevealData | null>(() => {
    if (!revealSeed) return null;

    if (revealSeed.kind === "object") {
      const success =
        objectState.status === "success" ? objectState : null;
      const freeObject = revealSeed.freeObject === true;
      return {
        ...revealSeed,
        eyebrow: success
          ? freeObject
            ? success.result.objetoIdentificado
              ? "Identificado pela IA"
              : "Identificação incerta"
            : "Revisado pela IA"
          : revealSeed.eyebrow,
        title: success ? success.result.nome : revealSeed.title,
        subtitle: success
          ? success.result.categoria
          : revealSeed.subtitle,
        category: success ? success.result.categoria : revealSeed.category,
        score: freeObject ? undefined : revealSeed.score,
        uncertain: success ? !success.result.objetoIdentificado : false,
        sections: success ? objectRevealSections(success.result) : [],
        analysisText: success ? objectAnalysisToText(success.result) : undefined,
        analysis: success?.result,
        analysisId: objectRecordId,
        cloudAvailable,
        meta: success
          ? `${success.model} · ${revealElapsed(success.elapsedMs)}`
          : undefined,
        state: objectState,
      };
    }

    const sceneState: AiRequestState<SceneAnalysis> = scene?.state ?? {
      status: "idle",
    };
    const success = sceneState.status === "success" ? sceneState : null;
    return {
      ...revealSeed,
      sections: success ? sceneRevealSections(success.result) : [],
      analysisText: success ? sceneAnalysisToText(success.result) : undefined,
      analysis: success?.result,
      analysisId: sceneRecordId,
      cloudAvailable,
      meta: success
        ? `${success.model} · ${revealElapsed(success.elapsedMs)}`
        : undefined,
      state: sceneState,
    };
  }, [cloudAvailable, objectRecordId, objectState, revealSeed, scene, sceneRecordId]);

  const saveObjectRecord = useCallback(
    async (subject: CapturedSubject, analysis: ObjectAnalysis, model: string) => {
      try {
        let image: string | null = subject.image;
        try {
          image = await createStorageImage(subject.image, 720, 0.76);
        } catch (error) {
          console.warn("[history] Não foi possível comprimir o recorte:", error);
        }

        const saved = await onAddHistory({
          kind: "object",
          title: analysis.nome || subject.displayName,
          category: analysis.categoria || subject.category,
          image,
          summary: truncate(
            analysis.descricao || analysis.funcao || "Análise de objeto.",
            170,
          ),
          createdAt: Date.now(),
          confidence: subject.score,
          model,
          analysis,
        });
        if (saved) setObjectRecordId(saved.id);
      } catch (error) {
        notify(
          "error",
          "Análise não salva no histórico",
          error instanceof Error ? error.message : undefined,
        );
      }
    },
    [notify, onAddHistory],
  );

  const saveSceneRecord = useCallback(
    async (image: string, analysis: SceneView["state"], model: string) => {
      try {
        if (analysis.status !== "success") return;
        let storedImage: string | null = image;
        try {
          storedImage = await createStorageImage(image, 720, 0.74);
        } catch (error) {
          console.warn("[history] Não foi possível comprimir a cena:", error);
        }

        const saved = await onAddHistory({
          kind: "scene",
          title: analysis.result.titulo || "Cena analisada",
          category: "Cena",
          image: storedImage,
          summary: truncate(analysis.result.resumo || "Análise de cena.", 170),
          createdAt: Date.now(),
          confidence: null,
          model,
          analysis: analysis.result,
        });
        if (saved) setSceneRecordId(saved.id);
      } catch (error) {
        notify(
          "error",
          "Análise não salva no histórico",
          error instanceof Error ? error.message : undefined,
        );
      }
    },
    [notify, onAddHistory],
  );

  const requestObjectAnalysis = useCallback(
    async (subject: CapturedSubject, correction?: string) => {
      objectAbortRef.current?.abort();
      const controller = new AbortController();
      objectAbortRef.current = controller;
      setObjectRecordId(null);
      setObjectState({ status: "loading" });

      try {
        const detection =
          subject.score > 0
            ? { label: subject.label, score: subject.score }
            : undefined;
        const response = await analyzeObjectImage(
          subject.image,
          detection,
          controller.signal,
          subject.contextImage,
          correction,
        );
        if (controller.signal.aborted) return;

        setObjectState({
          status: "success",
          result: response.analysis,
          model: response.meta.model,
          elapsedMs: response.meta.elapsedMs,
        });

        if (settings.saveHistory) {
          void saveObjectRecord(subject, response.analysis, response.meta.model);
        }
      } catch (error) {
        if (controller.signal.aborted || isAbortError(error)) {
          if (objectAbortRef.current === controller) {
            setObjectState({ status: "idle" });
          }
          return;
        }
        const info = getAnalysisErrorMessage(error);
        setObjectState({ status: "error", message: info.message, code: info.code });
      } finally {
        if (objectAbortRef.current === controller) {
          objectAbortRef.current = null;
        }
      }
    },
    [saveObjectRecord, settings.saveHistory],
  );

  const handleSelectDetection = useCallback(
    (detection: Detection) => {
      const source = staticMode ? stageImageRef.current : camera.videoRef.current;
      if (!source) {
        notify(
          "error",
          "Imagem ainda não está pronta",
          "Aguarde o carregamento e tente novamente.",
        );
        return;
      }

      try {
        const crop = captureSubjectCrop(source, detection.box, { maxDimension: 1280, paddingRatio: 0.28 });
        const contextFrame = !staticMode && camera.videoRef.current && isVideoReady(camera.videoRef.current)
          ? captureVideoFrame(camera.videoRef.current, 1440, 0.84)
          : (uploadedSrc ?? undefined);
        const subject: CapturedSubject = {
          key: `${detection.id}-${Date.now()}`,
          id: detection.id,
          label: detection.label,
          displayName: detection.displayName,
          category: detection.category,
          score: detection.score,
          image: crop,
          contextImage: contextFrame && contextFrame !== crop ? contextFrame : undefined,
          capturedAt: Date.now(),
          source: uploadedSrc ? "image" : "camera",
        };

        setSelected(subject);
        setSelectedDetectionId(detection.id);
        setObjectState({ status: "idle" });
        setPanelTab("object");
        setSheetOpen(true);

        scheduleReveal(
          {
            kind: "object",
            image: crop,
            fit: "contain",
            eyebrow: "Objeto detectado",
            title: subject.displayName,
            subtitle: `${subject.category} • ${subject.label}`,
            category: subject.category,
            score: subject.score,
          },
          () => {
            if (settings.autoAnalyze) {
              void requestObjectAnalysis(subject);
            }
          },
        );
      } catch (error) {
        notify(
          "error",
          "Não foi possível capturar o objeto",
          error instanceof Error ? error.message : undefined,
        );
      }
    },
    [
      camera.videoRef,
      notify,
      requestObjectAnalysis,
      scheduleReveal,
      settings.autoAnalyze,
      staticMode,
      uploadedSrc,
    ],
  );

  const analyzeScene = useCallback(async () => {
    let image: string | null = null;

    if (uploadedSrc) {
      image = uploadedSrc;
    } else if (still) {
      image = still.src;
    } else if (cameraActive && isVideoReady(camera.videoRef.current)) {
      try {
        image = captureVideoFrame(camera.videoRef.current, 1440, 0.88);
      } catch (error) {
        notify(
          "error",
          "Não foi possível capturar a cena",
          error instanceof Error ? error.message : undefined,
        );
        return;
      }
    }

    if (!image) {
      notify("info", "Nenhuma imagem disponível", "Ative a câmera ou envie uma foto primeiro.");
      return;
    }

    sceneAbortRef.current?.abort();
    const controller = new AbortController();
    sceneAbortRef.current = controller;
    setSceneRecordId(null);
    const createdAt = Date.now();
    setScene({ image, createdAt, state: { status: "loading" } });
    setPanelTab("scene");
    setSheetOpen(true);

    scheduleReveal({
      kind: "scene",
      image,
      fit: "cover",
      eyebrow: "Visão ampla",
      title: "Cena capturada",
      subtitle: "Print preservado para análise",
      category: "Cena",
    });

    try {
      const response = await analyzeSceneImage(image, controller.signal);
      if (controller.signal.aborted) return;

      const successState = {
        status: "success" as const,
        result: response.analysis,
        model: response.meta.model,
        elapsedMs: response.meta.elapsedMs,
      };
      setScene((current) =>
        current && current.image === image
          ? { ...current, state: successState }
          : current,
      );

      if (settings.saveHistory) {
        void saveSceneRecord(image, successState, response.meta.model);
      }
    } catch (error) {
      if (controller.signal.aborted || isAbortError(error)) {
        if (sceneAbortRef.current === controller) {
          setScene((current) =>
            current ? { ...current, state: { status: "idle" } } : current,
          );
        }
        return;
      }
      const info = getAnalysisErrorMessage(error);
      setScene((current) =>
        current
          ? {
              ...current,
              state: { status: "error", message: info.message, code: info.code },
            }
          : current,
      );
    } finally {
      if (sceneAbortRef.current === controller) {
        sceneAbortRef.current = null;
      }
    }
  }, [
    camera.videoRef,
    cameraActive,
    notify,
    saveSceneRecord,
    scheduleReveal,
    settings.saveHistory,
    still,
    uploadedSrc,
  ]);

  const handleIdentifyFreeObject = useCallback(async () => {
    let image: string | null = null;
    let contextImage: string | undefined;

    if (uploadedSrc) {
      image = uploadedSrc;
      contextImage = uploadedSrc;
    } else if (still) {
      image = still.src;
      contextImage = still.src;
    } else if (cameraActive && isVideoReady(camera.videoRef.current)) {
      try {
        image = captureVideoFrame(camera.videoRef.current, 1440, 0.88);
        contextImage = image;
      } catch (error) {
        notify(
          "error",
          "Não foi possível capturar a imagem",
          error instanceof Error ? error.message : undefined,
        );
        return;
      }
    }

    if (!image) {
      notify("info", "Nenhuma imagem disponível", "Ative a câmera ou envie uma foto primeiro.");
      return;
    }

    const subject: CapturedSubject = {
      key: `free-${Date.now()}`,
      id: 0,
      label: "objeto livre",
      displayName: "Objeto em destaque",
      category: "Identificação livre",
      score: 0,
      image,
      contextImage,
      capturedAt: Date.now(),
      source: uploadedSrc ? "image" : "camera",
    };    objectAbortRef.current?.abort();
    setSelected(subject);
    setSelectedDetectionId(null);
    setObjectState({ status: "idle" });
    setPanelTab("object");
    setSheetOpen(true);

    scheduleReveal(
      {
        kind: "object",
        image,
        fit: "contain",
        eyebrow: "Identificação livre",
        title: "Objeto em destaque",
        subtitle: "Fora do catálogo local · análise por IA",
        category: "Identificação livre",
        freeObject: true,
      },
      () => {
        void requestObjectAnalysis(subject);
      },
    );
  }, [
    camera.videoRef,
    cameraActive,
    notify,
    requestObjectAnalysis,
    scheduleReveal,
    still,
    uploadedSrc,
  ]);

  const handleClearObject = useCallback(() => {
    objectAbortRef.current?.abort();
    objectAbortRef.current = null;
    setSelected(null);
    setSelectedDetectionId(null);
    setObjectState({ status: "idle" });
    setPanelTab("detections");
    closeReveal();
  }, [closeReveal]);

  const handleCancelObject = useCallback(() => {
    objectAbortRef.current?.abort();
    objectAbortRef.current = null;
    setObjectState({ status: "idle" });
  }, []);

  const handleClearScene = useCallback(() => {
    sceneAbortRef.current?.abort();
    sceneAbortRef.current = null;
    setScene(null);
    setPanelTab("detections");
    closeReveal();
  }, [closeReveal]);

  const handleCancelScene = useCallback(() => {
    sceneAbortRef.current?.abort();
    sceneAbortRef.current = null;
    setScene((current) =>
      current ? { ...current, state: { status: "idle" } } : current,
    );
  }, []);

  const startCamera = useCallback(async () => {
    setStill(null);
    setStageImageReady(false);
    setSelected(null);
    setSelectedDetectionId(null);
    setObjectState({ status: "idle" });
    setObjectRecordId(null);
    setScene(null);
    setSceneRecordId(null);
    setPanelTab("detections");
    setDetectionEnabled(true);
    closeReveal();
    const ok = await camera.start();
    if (!ok) {
      // O estado de erro da câmera já apresenta a orientação adequada.
    }
  }, [camera, closeReveal]);

  const handleStopCamera = useCallback(() => {
    camera.stop();
    setStill(null);
    setStageImageReady(false);
    setSelected(null);
    setSelectedDetectionId(null);
    setObjectState({ status: "idle" });
    setObjectRecordId(null);
    setScene(null);
    setSceneRecordId(null);
    setPanelTab("detections");
    setDetectionEnabled(true);
    setSheetOpen(false);
    closeReveal();
    notify("info", "Câmera encerrada", "O acesso à câmera foi liberado.");
  }, [camera, closeReveal, notify]);

  const handleSwitchCamera = useCallback(async () => {
    const result = await camera.switchCamera();
    notify(
      result.ok ? "success" : "info",
      result.ok ? "Câmera alternada" : "Não foi possível alternar",
      result.message,
    );
  }, [camera, notify]);

  const handleCapture = useCallback(() => {
    const video = camera.videoRef.current;
    if (!isVideoReady(video)) {
      notify("error", "Câmera ainda não está pronta", "Aguarde a imagem estabilizar.");
      return;
    }

    try {
      const src = captureVideoFrame(video, 1600, 0.9);
      setStageImageReady(false);
      setStill({ src, createdAt: Date.now() });
      setSelected(null);
      setSelectedDetectionId(null);
      setObjectState({ status: "idle" });
      setScene(null);
      setDetectionEnabled(false);
      setPanelTab("detections");
      setSheetOpen(false);
      scheduleReveal({
        kind: "scene",
        image: src,
        fit: "cover",
        eyebrow: "Quadro capturado",
        title: "Print registrado",
        subtitle: "Câmera local · imagem preservada",
        category: "Captura",
      });
      notify(
        "success",
        "Quadro capturado",
        "O print foi exibido na tela grande. Você também pode analisar a cena.",
      );
    } catch (error) {
      notify(
        "error",
        "Não foi possível capturar",
        error instanceof Error ? error.message : undefined,
      );
    }
  }, [camera.videoRef, notify, scheduleReveal]);

  const handleReturnToCamera = useCallback(() => {
    setStill(null);
    setStageImageReady(false);
    setSelected(null);
    setSelectedDetectionId(null);
    setObjectState({ status: "idle" });
    setObjectRecordId(null);
    setScene(null);
    setSceneRecordId(null);
    setPanelTab("detections");
    setDetectionEnabled(true);
    setSheetOpen(false);
    closeReveal();
  }, [closeReveal]);

  const handleUseCamera = useCallback(async () => {
    onClearUploadedImage();
    await startCamera();
  }, [onClearUploadedImage, startCamera]);

  const handleToggleDetection = useCallback(() => {
    setDetectionEnabled((current) => !current);
  }, []);

  const handleRetryDetection = useCallback(() => {
    if (staticMode) {
      imageDetection.retry();
    } else {
      cameraDetection.retry();
    }
  }, [cameraDetection, imageDetection, staticMode]);

  const handleAnalyzeObject = useCallback(() => {
    if (!selected) return;
    void requestObjectAnalysis(selected);
  }, [requestObjectAnalysis, selected]);

  const toggleFullscreen = useCallback(() => {
    const stage = stageRef.current;
    if (!stage) return;

    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => undefined);
      return;
    }

    stage.requestFullscreen?.().catch(() => {
      notify("info", "Tela cheia indisponível", "Este navegador não permitiu entrar em tela cheia.");
    });
  }, [notify]);

  useEffect(() => {
    if (!autoStartCamera || uploadedSrc || autoStartedRef.current) return;
    autoStartedRef.current = true;
    void camera.start();
    // A intenção é iniciar apenas uma vez ao entrar na câmera.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoStartCamera, uploadedSrc]);

  useEffect(() => {
    // O load pode acontecer antes deste efeito (imagem em cache/data URL).
    const image = stageImageRef.current;
    const alreadyLoaded = Boolean(
      image && image.complete && image.naturalWidth > 0,
    );
    setStageImageReady(alreadyLoaded);
    setStageDimensions(
      alreadyLoaded && image
        ? { width: image.naturalWidth, height: image.naturalHeight }
        : { width: 0, height: 0 },
    );
    setSelected(null);
    setSelectedDetectionId(null);
    setObjectState({ status: "idle" });
    setObjectRecordId(null);
    setScene(null);
    setSceneRecordId(null);
    setPanelTab("detections");
    closeReveal();

    if (uploadedSrc) {
      camera.stop();
      setSheetOpen(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [closeReveal, staticKey]);

  useEffect(() => {
    if (!staticKey || !stageImageReady || imageDetection.status !== "ready") return;
    if (openedStaticRef.current === staticKey) return;
    openedStaticRef.current = staticKey;
    if (imageDetection.detections.length > 0) {
      setSheetOpen(true);
    }
  }, [imageDetection.detections.length, imageDetection.status, stageImageReady, staticKey]);

  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener("fullscreenchange", handleFullscreenChange);
    return () => {
      document.removeEventListener("fullscreenchange", handleFullscreenChange);
    };
  }, []);

  useEffect(() => {
    return () => {
      objectAbortRef.current?.abort();
      sceneAbortRef.current?.abort();
      if (revealTimerRef.current !== null) {
        window.clearTimeout(revealTimerRef.current);
      }
    };
  }, []);

  const stageMediaDimensions = useMemo(() => {
    if (staticMode) {
      if (stageDimensions.width > 0) return stageDimensions;
      if (uploadedImage) {
        return { width: uploadedImage.width, height: uploadedImage.height };
      }
      return { width: 0, height: 0 };
    }
    return camera.dimensions;
  }, [camera.dimensions, stageDimensions, staticMode, uploadedImage]);

  const statusLabel = staticMode
    ? uploadedSrc
      ? "Imagem"
      : "Captura"
    : camera.status === "requesting"
      ? "Conectando"
      : cameraActive
        ? detectionEnabled
          ? "Ao vivo"
          : "Pausado"
        : camera.status === "error"
          ? "Erro"
          : "Aguardando";

  const statusDotClass =
    camera.status === "error" && !staticMode
      ? "status-dot--danger"
      : cameraActive
        ? detectionEnabled
          ? "status-dot--live"
          : "status-dot--warning"
        : "status-dot--cyan";

  return (
    <main className="studio">
      <nav className="studio-rail" aria-label="Áreas do estúdio">
        <span
          className={`studio-rail__status ${
            cloudAvailable ? "studio-rail__status--cloud" : ""
          }`}
          title={
            cloudAvailable
              ? "Conta conectada: histórico, imagens, preços e conversas salvos na nuvem."
              : "Histórico local. Entre para sincronizar na nuvem."
          }
        >
          <span
            className={`status-dot ${
              cloudAvailable ? "status-dot--live" : "status-dot--cyan"
            }`}
            aria-hidden="true"
          />
          {cloudAvailable ? "Nuvem" : "Local"}
        </span>

        <button
          type="button"
          className="studio-rail__btn"
          onClick={() => {
            setSheetOpen(false);
            stageRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
          }}
        >
          <Camera size={17} aria-hidden="true" />
          <span>Câmera</span>
        </button>

        <button
          type="button"
          className={`studio-rail__btn ${
            panelTab === "detections" ? "is-active" : ""
          }`}
          onClick={() => {
            setPanelTab("detections");
            setSheetOpen(true);
          }}
        >
          <ScanSearch size={17} aria-hidden="true" />
          <span>Objetos</span>
          {detections.length > 0 && (
            <span className="studio-rail__badge">{detections.length}</span>
          )}
        </button>

        <button
          type="button"
          className={`studio-rail__btn ${
            panelTab === "object" || panelTab === "scene" ? "is-active" : ""
          }`}
          onClick={() => {
            setPanelTab(selected ? "object" : scene ? "scene" : "detections");
            setSheetOpen(true);
          }}
        >
          <Sparkles size={17} aria-hidden="true" />
          <span>Análise</span>
        </button>

        <button type="button" className="studio-rail__btn" onClick={onOpenHistory}>
          <History size={17} aria-hidden="true" />
          <span>Histórico</span>
          {historyCount > 0 && (
            <span className="studio-rail__badge">{historyCount}</span>
          )}
        </button>

        <div className="studio-rail__spacer" aria-hidden="true" />

        <button type="button" className="studio-rail__btn" onClick={onOpenAuth}>
          <UserRound size={17} aria-hidden="true" />
          <span>Conta</span>
        </button>

        <button type="button" className="studio-rail__btn" onClick={onOpenSettings}>
          <Settings2 size={17} aria-hidden="true" />
          <span>Ajustes</span>
        </button>
      </nav>

      <div className="studio-main">
        <section className="camera-card" aria-label="Estúdio de visão">
          <div
            ref={stageRef}
            className={`camera-stage ${staticMode ? "camera-stage--static" : ""}`}
          >
            {!staticMode && (
              <video
                ref={camera.setVideoRef}
                className={`stage-media stage-media--cover ${
                  cameraActive ? "is-visible" : ""
                }`}
                autoPlay
                playsInline
                muted
              />
            )}

            {staticMode && (
              <img
                ref={stageImageRef}
                className={`stage-media stage-media--contain ${
                  stageImageReady ? "is-visible" : ""
                }`}
                src={staticKey ?? undefined}
                alt={
                  uploadedSrc
                    ? uploadedImage?.fileName
                      ? `Imagem enviada: ${uploadedImage.fileName}`
                      : "Imagem enviada para análise"
                    : "Quadro capturado da câmera"
                }
                onLoad={(event) => {
                  setStageImageReady(true);
                  setStageDimensions({
                    width: event.currentTarget.naturalWidth,
                    height: event.currentTarget.naturalHeight,
                  });
                }}
                onError={() =>
                  notify(
                    "error",
                    "Não foi possível exibir a imagem",
                    "Tente enviar o arquivo novamente.",
                  )
                }
              />
            )}

            {staticMode && !stageImageReady && (
              <div className="stage-state stage-state--overlay" aria-live="polite">
                <span className="spinner spinner--lg" aria-hidden="true" />
                <p className="stage-state__compact">Preparando a imagem…</p>
              </div>
            )}

            {!staticMode && camera.status !== "active" && (
              <div className="stage-state stage-state--overlay">
                {camera.status === "requesting" ? (
                  <>
                    <span className="stage-state__icon stage-state__icon--soft">
                      <span className="spinner spinner--lg" aria-hidden="true" />
                    </span>
                    <h2>Conectando à câmera…</h2>
                    <p>Confirme a permissão do navegador se solicitado.</p>
                  </>
                ) : camera.status === "error" && camera.error ? (
                  <>
                    <span className="stage-state__icon stage-state__icon--danger">
                      <CameraOff size={24} aria-hidden="true" />
                    </span>
                    <h2>{camera.error.message}</h2>
                    <p>{camera.error.hint}</p>
                    <div className="stage-state__actions">
                      <button
                        type="button"
                        className="btn btn--primary"
                        onClick={() => void startCamera()}
                      >
                        <RefreshCw size={15} aria-hidden="true" />
                        Tentar novamente
                      </button>
                      <button
                        type="button"
                        className="btn btn--secondary"
                        onClick={onRequestUpload}
                      >
                        <ImagePlus size={15} aria-hidden="true" />
                        Enviar imagem
                      </button>
                    </div>
                  </>
                ) : (
                  <>
                    <span className="stage-state__icon">
                      <Camera size={24} aria-hidden="true" />
                    </span>
                    <h2>Sua câmera está pronta</h2>
                    <p>
                      Ative o acesso para reconhecer objetos em tempo real. O vídeo
                      nunca sai do seu dispositivo.
                    </p>
                    <div className="stage-state__actions">
                      <button
                        type="button"
                        className="btn btn--primary"
                        onClick={() => void startCamera()}
                      >
                        <Camera size={16} aria-hidden="true" />
                        Ativar câmera
                      </button>
                      <button
                        type="button"
                        className="btn btn--secondary"
                        onClick={onRequestUpload}
                      >
                        <ImagePlus size={16} aria-hidden="true" />
                        Usar imagem
                      </button>
                    </div>
                  </>
                )}
              </div>
            )}

            {showOverlay && (
              <ObjectOverlay
                sourceRef={staticMode ? stageImageRef : camera.videoRef}
                detections={detections}
                selectedId={selectedDetectionId}
                visible={showOverlay}
                objectFit={staticMode ? "contain" : "cover"}
                onSelect={handleSelectDetection}
              />
            )}

            <div className="stage-frame" aria-hidden="true">
              <span className="stage-corner stage-corner--tl" />
              <span className="stage-corner stage-corner--tr" />
              <span className="stage-corner stage-corner--bl" />
              <span className="stage-corner stage-corner--br" />
            </div>

            <div className="stage-hud stage-hud--top">
              <span className={`stage-live ${cameraActive ? "stage-live--on" : ""}`}>
                <span className={`status-dot ${statusDotClass}`} aria-hidden="true" />
                {statusLabel}
              </span>
              <span className="stage-resolution">
                {stageMediaDimensions.width > 0
                  ? `${stageMediaDimensions.width} × ${stageMediaDimensions.height}`
                  : "—"}
              </span>
              <div className="stage-hud__actions">
                {cameraActive && camera.devices.length > 1 && !staticMode && (
                  <button
                    type="button"
                    className="stage-tool"
                    onClick={() => void handleSwitchCamera()}
                    title={camera.activeDeviceLabel ?? "Alternar câmera"}
                    aria-label="Alternar câmera"
                  >
                    <SwitchCamera size={16} aria-hidden="true" />
                  </button>
                )}
                <button
                  type="button"
                  className="stage-tool"
                  onClick={toggleFullscreen}
                  aria-label={isFullscreen ? "Sair da tela cheia" : "Tela cheia"}
                  title={isFullscreen ? "Sair da tela cheia" : "Tela cheia"}
                >
                  {isFullscreen ? (
                    <Minimize2 size={16} aria-hidden="true" />
                  ) : (
                    <Maximize2 size={16} aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            {detections.length > 0 && (
              <div className="stage-count" aria-hidden="true">
                <Crosshair size={12} />
                {detections.length} {detections.length === 1 ? "objeto" : "objetos"}
              </div>
            )}
          </div>

          <div className="detection-rail" aria-label="Objetos detectados">
            {detections.length > 0 ? (
              detections.map((detection) => (
                <button
                  key={detection.id}
                  type="button"
                  className={`detection-chip ${
                    selectedDetectionId === detection.id ? "is-active" : ""
                  }`}
                  onClick={() => handleSelectDetection(detection)}
                >
                  <span className="detection-chip__dot" aria-hidden="true" />
                  <span className="detection-chip__name">{detection.displayName}</span>
                  <span className="detection-chip__score">{formatScore(detection.score)}</span>
                </button>
              ))
            ) : (
              <div className="detection-rail__idle">
                <ScanSearch size={14} aria-hidden="true" />
                {staticMode
                  ? imageDetection.status === "loading"
                    ? "Analisando objetos na imagem…"
                    : "Toque na imagem ou abra o painel para ver detalhes"
                  : cameraActive
                    ? "Aponte a câmera para um objeto"
                    : "Ative a câmera para detectar objetos"}
              </div>
            )}
          </div>

          <div className="studio-controls">
            {staticMode ? (
              <>
                <div className="studio-controls__group">
                  <button
                    type="button"
                    className="btn btn--primary"
                    onClick={() => void analyzeScene()}
                    disabled={!stageImageReady}
                  >
                    <Sparkles size={16} aria-hidden="true" />
                    Analisar cena com IA
                  </button>
                  {detectorStatus === "error" && (
                    <button
                      type="button"
                      className="btn btn--secondary"
                      onClick={handleRetryDetection}
                    >
                      <RefreshCw size={15} aria-hidden="true" />
                      Detectar novamente
                    </button>
                  )}
                  {still && (
                    <button
                      type="button"
                      className="btn btn--ghost"
                      onClick={() => {
                        downloadDataUrl(
                          still.src,
                          timestampedFilename("visual-ai-captura"),
                        );
                        notify("success", "Foto baixada", "A captura foi salva.");
                      }}
                    >
                      <Download size={15} aria-hidden="true" />
                      Baixar foto
                    </button>
                  )}
                </div>
                <div className="studio-controls__group studio-controls__group--end">
                  {still ? (
                    <button
                      type="button"
                      className="btn btn--secondary"
                      onClick={handleReturnToCamera}
                    >
                      <Camera size={15} aria-hidden="true" />
                      Voltar à câmera
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="btn btn--secondary"
                      onClick={onRequestUpload}
                    >
                      <ImagePlus size={15} aria-hidden="true" />
                      Nova imagem
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn btn--ghost"
                    onClick={() => void handleUseCamera()}
                  >
                    <Camera size={15} aria-hidden="true" />
                    Usar câmera
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="studio-controls__group">
                  <button
                    type="button"
                    className={`btn ${
                      cameraActive ? "btn--secondary" : "btn--primary"
                    }`}
                    onClick={() =>
                      cameraActive ? handleToggleDetection() : void startCamera()
                    }
                  >
                    {cameraActive ? (
                      detectionEnabled ? (
                        <>
                          <Pause size={16} aria-hidden="true" />
                          Pausar detecção
                        </>
                      ) : (
                        <>
                          <Play size={16} aria-hidden="true" />
                          Retomar detecção
                        </>
                      )
                    ) : (
                      <>
                        <Camera size={16} aria-hidden="true" />
                        Ativar câmera
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    className="btn btn--secondary"
                    onClick={handleCapture}
                    disabled={!cameraActive}
                  >
                    <Crosshair size={16} aria-hidden="true" />
                    Capturar
                  </button>

                  <button
                    type="button"
                    className="btn btn--secondary"
                    onClick={() => void analyzeScene()}
                    disabled={!canAnalyzeScene}
                  >
                    <Sparkles size={16} aria-hidden="true" />
                    Analisar cena
                  </button>
                </div>

                <div className="studio-controls__group studio-controls__group--end">
                  <button
                    type="button"
                    className="icon-btn"
                    onClick={onRequestUpload}
                    title="Enviar imagem"
                    aria-label="Enviar imagem"
                  >
                    <ImagePlus size={17} aria-hidden="true" />
                  </button>
                  {camera.devices.length > 1 && cameraActive && (
                    <button
                      type="button"
                      className="icon-btn"
                      onClick={() => void handleSwitchCamera()}
                      title="Alternar câmera"
                      aria-label="Alternar câmera"
                    >
                      <SwitchCamera size={17} aria-hidden="true" />
                    </button>
                  )}
                  {cameraActive && (
                    <button
                      type="button"
                      className="icon-btn icon-btn--danger"
                      onClick={handleStopCamera}
                      title="Encerrar câmera"
                      aria-label="Encerrar câmera"
                    >
                      <X size={17} aria-hidden="true" />
                    </button>
                  )}
                </div>
              </>
            )}
          </div>

          <div className="studio-stage-meta">
            <span className="studio-stage-meta__item">
              <span
                className={`status-dot ${
                  detectorStatus === "ready"
                    ? "status-dot--live"
                    : detectorStatus === "error"
                      ? "status-dot--danger"
                      : "status-dot--cyan"
                }`}
                aria-hidden="true"
              />
              {detectorStatus === "ready"
                ? "Detector local ativo"
                : detectorStatus === "loading"
                  ? "Carregando detector"
                  : "Detector com falha"}
            </span>
            <span className="studio-stage-meta__divider" aria-hidden="true" />
            <span className="studio-stage-meta__item">EfficientDet-Lite0 · COCO 80</span>
            <span className="studio-stage-meta__divider" aria-hidden="true" />
            <span className="studio-stage-meta__item">
              Limiar {Math.round(settings.confidenceThreshold * 100)}%
            </span>
            {!staticMode && fps > 0 && (
              <>
                <span className="studio-stage-meta__divider" aria-hidden="true" />
                <span className="studio-stage-meta__item">{fps.toFixed(1)} fps</span>
              </>
            )}
            {!staticMode && camera.error && (
              <button
                type="button"
                className="studio-stage-meta__error"
                onClick={() => void startCamera()}
              >
                <CircleAlert size={12} aria-hidden="true" />
                Reconectar
              </button>
            )}
          </div>
        </section>
      </div>

      <div className="studio-panel-column">
        <AnalysisPanel
          tab={panelTab}
          onTabChange={setPanelTab}
          detections={detections}
          selectedDetectionId={selectedDetectionId}
          onSelectDetection={handleSelectDetection}
          selected={selected}
          objectState={objectState}
          scene={scene}
          health={health}
          detectorStatus={detectorStatus}
          detectorError={detectorError}
          fps={fps}
          sourceActive={sourceActive}
          sourceLabel={sourceLabel}
          canAnalyzeScene={canAnalyzeScene}
          autoAnalyze={settings.autoAnalyze}
          onAnalyzeObject={handleAnalyzeObject}
          onIdentifyFreeObject={() => void handleIdentifyFreeObject()}
          onCancelObject={handleCancelObject}
          onClearObject={handleClearObject}
          onAnalyzeScene={() => void analyzeScene()}
          onCancelScene={handleCancelScene}
          onClearScene={handleClearScene}
          onRefreshHealth={refreshHealth}
          onRetryDetection={handleRetryDetection}
          onOpenSettings={onOpenSettings}
          onRequestUpload={onRequestUpload}
          sheetOpen={sheetOpen}
          onToggleSheet={() => setSheetOpen((current) => !current)}
          notify={notify}
        />
      </div>

      {sheetOpen && (
        <button
          type="button"
          className="studio-sheet-backdrop"
          onClick={() => setSheetOpen(false)}
          aria-label="Recolher painel de análise"
        />
      )}

      <RevealScreen
        data={revealView}
        onClose={closeReveal}
        onAnalyze={() => {
          if (revealView?.kind === "object") {
            handleAnalyzeObject();
          } else {
            void analyzeScene();
          }
        }}
        onCancel={() => {
          if (revealView?.kind === "object") {
            handleCancelObject();
          } else {
            handleCancelScene();
          }
        }}
        onDownload={() => {
          if (!revealView) return;
          downloadDataUrl(
            revealView.image,
            timestampedFilename(
              revealView.kind === "object" ? "visual-ai-objeto" : "visual-ai-print",
            ),
          );
          notify("success", "Print baixado", "A imagem capturada foi salva.");
        }}
        onOpenAuth={onOpenAuth}
        notify={notify}
      />
    </main>
  );
}
