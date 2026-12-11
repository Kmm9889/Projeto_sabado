import type { CameraDeviceInfo, CameraErrorInfo } from "../types";

export class CameraAccessError extends Error {
  readonly code: string;
  readonly hint: string;

  constructor(code: string, message: string, hint: string) {
    super(message);
    this.name = "CameraAccessError";
    this.code = code;
    this.hint = hint;
  }
}

export interface CameraStreamResult {
  stream: MediaStream;
  deviceId: string | null;
  width: number;
  height: number;
}

function isMobileLike(): boolean {
  return (
    /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent) ||
    window.matchMedia("(max-width: 820px)").matches
  );
}

export function describeCameraError(error: unknown): CameraErrorInfo {
  if (error instanceof CameraAccessError) {
    return { code: error.code, message: error.message, hint: error.hint };
  }

  const name =
    typeof error === "object" && error !== null && "name" in error
      ? String((error as { name: unknown }).name)
      : "";

  switch (name) {
    case "NotAllowedError":
    case "PermissionDeniedError":
      return {
        code: "PERMISSION_DENIED",
        message: "O acesso à câmera foi negado.",
        hint: "Toque no ícone de câmera na barra de endereço, permita o acesso e tente novamente. Em iPhone, verifique Ajustes › Safari › Câmera.",
      };
    case "NotFoundError":
    case "DevicesNotFoundError":
      return {
        code: "CAMERA_NOT_FOUND",
        message: "Nenhuma câmera foi encontrada neste dispositivo.",
        hint: "Conecte uma webcam ou use a opção de enviar uma imagem da galeria.",
      };
    case "NotReadableError":
    case "TrackStartError":
      return {
        code: "CAMERA_BUSY",
        message: "A câmera não pôde ser iniciada.",
        hint: "Ela pode estar em uso por outro aplicativo ou aba. Feche os outros apps que usam a câmera e tente novamente.",
      };
    case "OverconstrainedError":
      return {
        code: "CAMERA_CONSTRAINTS",
        message: "A câmera não suporta a configuração solicitada.",
        hint: "Tente selecionar outra câmera ou recarregar a página.",
      };
    case "SecurityError":
      return {
        code: "INSECURE_CONTEXT",
        message: "O navegador bloqueou a câmera por segurança.",
        hint: "A câmera exige HTTPS ou localhost. Abra o site em https:// ou em http://localhost.",
      };
    case "AbortError":
      return {
        code: "CAMERA_ABORTED",
        message: "A inicialização da câmera foi interrompida.",
        hint: "Tente novamente.",
      };
    default:
      return {
        code: "CAMERA_UNKNOWN",
        message: "Não foi possível acessar a câmera.",
        hint: "Verifique as permissões do navegador ou use uma imagem da galeria.",
      };
  }
}

function ensureCameraSupport(): void {
  if (!window.isSecureContext) {
    throw new CameraAccessError(
      "INSECURE_CONTEXT",
      "A câmera está bloqueada porque a página não está em um contexto seguro.",
      "Use HTTPS ou acesse o site por http://localhost. Em celulares, abra via um túnel HTTPS ou faça o deploy com certificado.",
    );
  }

  if (!navigator.mediaDevices?.getUserMedia) {
    throw new CameraAccessError(
      "CAMERA_UNSUPPORTED",
      "Este navegador não oferece acesso à câmera.",
      "Atualize o navegador ou use Chrome, Edge, Safari ou Firefox em uma versão recente.",
    );
  }
}

export async function requestCameraStream(deviceId?: string): Promise<CameraStreamResult> {
  ensureCameraSupport();

  const mobile = isMobileLike();
  const baseVideo: MediaTrackConstraints = {
    width: { ideal: mobile ? 1280 : 1920 },
    height: { ideal: mobile ? 720 : 1080 },
    frameRate: { ideal: 30, max: 60 },
  };

  const attempts: MediaStreamConstraints[] = deviceId
    ? [
        { audio: false, video: { ...baseVideo, deviceId: { exact: deviceId } } },
        { audio: false, video: baseVideo },
      ]
    : [
        {
          audio: false,
          video: { ...baseVideo, facingMode: { ideal: "environment" } },
        },
        { audio: false, video: baseVideo },
        { audio: false, video: true },
      ];

  let lastError: unknown = null;

  for (const constraints of attempts) {
    try {
      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      const track = stream.getVideoTracks()[0];
      const settings = track?.getSettings();
      return {
        stream,
        deviceId: settings?.deviceId || deviceId || null,
        width: settings?.width ?? 0,
        height: settings?.height ?? 0,
      };
    } catch (error) {
      lastError = error;
      const name =
        typeof error === "object" && error !== null && "name" in error
          ? String((error as { name: unknown }).name)
          : "";

      if (name === "NotAllowedError" || name === "SecurityError") {
        break;
      }
    }
  }

  throw lastError ?? new Error("Camera unavailable");
}

export async function listVideoDevices(): Promise<CameraDeviceInfo[]> {
  if (!navigator.mediaDevices?.enumerateDevices) {
    return [];
  }

  const devices = await navigator.mediaDevices.enumerateDevices();
  return devices
    .filter((device) => device.kind === "videoinput")
    .map((device, index) => ({
      deviceId: device.deviceId,
      label: device.label || `Câmera ${index + 1}`,
    }));
}

export function stopMediaStream(stream: MediaStream | null): void {
  stream?.getTracks().forEach((track) => {
    track.onended = null;
    track.stop();
  });
}
