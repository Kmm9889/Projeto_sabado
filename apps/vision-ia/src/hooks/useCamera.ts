import { useCallback, useEffect, useRef, useState } from "react";
import {
  describeCameraError,
  listVideoDevices,
  requestCameraStream,
  stopMediaStream,
} from "../services/cameraService";
import type {
  CameraDeviceInfo,
  CameraDimensions,
  CameraErrorInfo,
  CameraStatus,
} from "../types";

interface SwitchCameraResult {
  ok: boolean;
  message: string;
}

export interface UseCameraResult {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  setVideoRef: (element: HTMLVideoElement | null) => void;
  status: CameraStatus;
  error: CameraErrorInfo | null;
  devices: CameraDeviceInfo[];
  activeDeviceId: string | null;
  activeDeviceLabel: string | null;
  dimensions: CameraDimensions;
  start: (deviceId?: string) => Promise<boolean>;
  stop: () => void;
  switchCamera: () => Promise<SwitchCameraResult>;
  clearError: () => void;
}

export function useCamera(): UseCameraResult {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [videoElement, setVideoElement] = useState<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const requestSequence = useRef(0);
  const mountedRef = useRef(true);

  const [stream, setStream] = useState<MediaStream | null>(null);
  const [status, setStatus] = useState<CameraStatus>("idle");
  const [error, setError] = useState<CameraErrorInfo | null>(null);
  const [devices, setDevices] = useState<CameraDeviceInfo[]>([]);
  const [activeDeviceId, setActiveDeviceId] = useState<string | null>(null);
  const [dimensions, setDimensions] = useState<CameraDimensions>({
    width: 0,
    height: 0,
  });

  const setVideoRef = useCallback((element: HTMLVideoElement | null) => {
    videoRef.current = element;
    setVideoElement(element);
  }, []);

  const refreshDevices = useCallback(async () => {
    try {
      const available = await listVideoDevices();
      if (mountedRef.current) {
        setDevices(available);
      }
    } catch (deviceError) {
      console.warn("[camera] Não foi possível listar câmeras:", deviceError);
    }
  }, []);

  const stop = useCallback(() => {
    requestSequence.current += 1;
    stopMediaStream(streamRef.current);
    streamRef.current = null;
    setStream(null);
    setStatus("idle");
    setError(null);
    setActiveDeviceId(null);
    setDimensions({ width: 0, height: 0 });
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const start = useCallback(
    async (deviceId?: string): Promise<boolean> => {
      const sequence = requestSequence.current + 1;
      requestSequence.current = sequence;

      stopMediaStream(streamRef.current);
      streamRef.current = null;
      setStream(null);
      setStatus("requesting");
      setError(null);
      setDimensions({ width: 0, height: 0 });

      try {
        const result = await requestCameraStream(deviceId);

        if (!mountedRef.current || sequence !== requestSequence.current) {
          stopMediaStream(result.stream);
          return false;
        }

        streamRef.current = result.stream;
        setStream(result.stream);
        setStatus("active");
        setActiveDeviceId(result.deviceId);
        setDimensions((current) => ({
          width: result.width || current.width,
          height: result.height || current.height,
        }));

        const track = result.stream.getVideoTracks()[0];
        if (track) {
          track.addEventListener(
            "ended",
            () => {
              if (streamRef.current !== result.stream) return;
              streamRef.current = null;
              setStream(null);
              setStatus("error");
              setError({
                code: "CAMERA_DISCONNECTED",
                message: "A câmera foi desconectada.",
                hint: "Reconecte o dispositivo ou escolha outra câmera e tente novamente.",
              });
            },
            { once: true },
          );
        }

        await refreshDevices();
        return true;
      } catch (cameraError) {
        if (!mountedRef.current || sequence !== requestSequence.current) {
          return false;
        }
        setStatus("error");
        setError(describeCameraError(cameraError));
        return false;
      }
    },
    [refreshDevices],
  );

  const switchCamera = useCallback(async (): Promise<SwitchCameraResult> => {
    if (status === "requesting") {
      return { ok: false, message: "Aguarde a câmera terminar de iniciar." };
    }

    let available = devices;
    if (available.length < 2) {
      try {
        available = await listVideoDevices();
        setDevices(available);
      } catch {
        // Mantém a lista atual.
      }
    }

    if (available.length < 2) {
      return {
        ok: false,
        message: "Nenhuma outra câmera disponível neste dispositivo.",
      };
    }

    const currentIndex = available.findIndex(
      (device) => device.deviceId === activeDeviceId,
    );
    const next = available[(currentIndex + 1) % available.length];
    const ok = await start(next.deviceId);

    return ok
      ? { ok: true, message: `Câmera alterada para ${next.label}.` }
      : {
          ok: false,
          message: error?.message ?? "Não foi possível alternar a câmera.",
        };
  }, [activeDeviceId, devices, error, start, status]);

  const clearError = useCallback(() => {
    setError(null);
    if (status === "error") {
      setStatus("idle");
    }
  }, [status]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      requestSequence.current += 1;
      stopMediaStream(streamRef.current);
      streamRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!navigator.mediaDevices?.addEventListener) return;

    const handleDeviceChange = () => {
      void refreshDevices();
    };

    navigator.mediaDevices.addEventListener("devicechange", handleDeviceChange);
    return () => {
      navigator.mediaDevices.removeEventListener("devicechange", handleDeviceChange);
    };
  }, [refreshDevices]);

  useEffect(() => {
    const video = videoElement;
    if (!video) return;

    if (!stream) {
      video.srcObject = null;
      return;
    }

    video.srcObject = stream;
    video.muted = true;

    let disposed = false;

    const handleReady = () => {
      if (disposed) return;
      const width = video.videoWidth;
      const height = video.videoHeight;
      if (width > 0 && height > 0) {
        setDimensions({ width, height });
      }
      void video.play().catch((playError) => {
        console.warn("[camera] Reprodução automática bloqueada:", playError);
      });
    };

    if (video.readyState >= 1) {
      handleReady();
    } else {
      video.addEventListener("loadedmetadata", handleReady, { once: true });
    }
    video.addEventListener("resize", handleReady);

    return () => {
      disposed = true;
      video.removeEventListener("loadedmetadata", handleReady);
      video.removeEventListener("resize", handleReady);
      if (video.srcObject === stream) {
        video.srcObject = null;
      }
    };
  }, [stream, videoElement]);

  const activeDeviceLabel =
    devices.find((device) => device.deviceId === activeDeviceId)?.label ?? null;

  return {
    videoRef,
    setVideoRef,
    status,
    error,
    devices,
    activeDeviceId,
    activeDeviceLabel,
    dimensions,
    start,
    stop,
    switchCamera,
    clearError,
  };
}
