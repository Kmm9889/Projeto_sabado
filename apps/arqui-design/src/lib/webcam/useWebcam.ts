import { useCallback, useEffect, useRef, useState, type RefObject } from "react";

export type WebcamStatus = "idle" | "requesting" | "active" | "error";

export interface WebcamDevice {
  deviceId: string;
  label: string;
}

export interface WebcamState {
  status: WebcamStatus;
  error: string | null;
  stream: MediaStream | null;
  videoRef: RefObject<HTMLVideoElement>;
  resolution: { width: number; height: number };
  devices: WebcamDevice[];
  selectedDeviceId: string;
}

export const DEFAULT_WEBCAM: WebcamState = {
  status: "idle",
  error: null,
  stream: null,
  videoRef: { current: null },
  resolution: { width: 1280, height: 720 },
  devices: [],
  selectedDeviceId: "",
};

export function useWebcam() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [status, setStatus] = useState<WebcamStatus>("idle");
  const [error, setError] = useState<string | null>(null);
  const [resolution, setResolution] = useState({ width: 1280, height: 720 });
  const [devices, setDevices] = useState<WebcamDevice[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState("");

  const stopStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
  }, []);

  const refreshDevices = useCallback(async () => {
    if (!navigator.mediaDevices?.enumerateDevices) return;
    try {
      const available = await navigator.mediaDevices.enumerateDevices();
      const cameras = available
        .filter((device) => device.kind === "videoinput")
        .map((device, index) => ({
          deviceId: device.deviceId,
          label: device.label || `Câmera ${index + 1}`,
        }));
      setDevices(cameras);
      setSelectedDeviceId((current) => {
        if (current && cameras.some((camera) => camera.deviceId === current)) return current;
        return cameras[0]?.deviceId ?? "";
      });
    } catch {
      // A enumeração de dispositivos é opcional; a câmera padrão continua funcionando.
    }
  }, []);

  useEffect(() => {
    void refreshDevices();
  }, [refreshDevices]);

  const start = useCallback(
    async (deviceId?: string) => {
      stopStream();
      setStatus("requesting");
      setError(null);

      try {
        const targetId = deviceId ?? selectedDeviceId;
        const videoConstraints = targetId
          ? {
              deviceId: { exact: targetId },
              width: { ideal: 1280 },
              height: { ideal: 720 },
            }
          : {
              width: { ideal: 1280 },
              height: { ideal: 720 },
              facingMode: "user",
            };

        const stream = await navigator.mediaDevices.getUserMedia({
          video: videoConstraints,
          audio: false,
        });
        streamRef.current = stream;
        setStatus("active");
        const video = videoRef.current;
        if (video) {
          video.srcObject = stream;
          await video.play().catch(() => undefined);
        }
        const track = stream.getVideoTracks()[0];
        if (track) {
          const capabilities = (track.getCapabilities?.() ?? {}) as { widthRange?: number[] };
          const range = capabilities?.widthRange;
          const ideal = range ? Number(range[1]) : 1280;
          const height = Math.round((ideal * 9) / 16);
          setResolution({ width: ideal, height });
          const actualId = track.getSettings?.().deviceId;
          if (actualId) setSelectedDeviceId(actualId);
        }
        // Com a permissão concedida os rótulos das câmeras ficam disponíveis.
        void refreshDevices();
        return true;
      } catch (err) {
        setStatus("error");
        setError(
          err instanceof Error
            ? `Webcam indisponivel: ${err.message}. Verifique as permissoes do navegador e a integracao do hardware.`
            : "Webcam indisponivel."
        );
        return false;
      }
    },
    [stopStream, selectedDeviceId, refreshDevices]
  );

  const stop = useCallback(() => {
    stopStream();
    const video = videoRef.current;
    if (video) {
      video.srcObject = null;
      video.pause();
    }
    setStatus("idle");
  }, [stopStream]);

  useEffect(() => () => stopStream(), [stopStream]);

  return {
    status,
    error,
    stream: streamRef.current,
    videoRef,
    resolution,
    devices,
    selectedDeviceId,
    setSelectedDeviceId,
    start,
    stop,
  };
}
