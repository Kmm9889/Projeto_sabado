import { useEffect, useRef } from "react";
import type { HandState } from "../../types/hand";
import type { WebcamStatus } from "../../lib/webcam/useWebcam";

interface WebcamViewProps {
  videoRef: { current: HTMLVideoElement | null };
  hands: HandState[];
  gestureLabel?: string;
  paused?: boolean;
  active?: boolean;
  status?: WebcamStatus;
  error?: string | null;
}

/** Conexões do esqueleto da mão (mesmas do MediaPipe Hands). */
const HAND_CONNECTIONS: Array<[number, number]> = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20],
  [0, 17],
];

export default function WebcamView({
  videoRef,
  hands,
  gestureLabel,
  paused,
  active = true,
  status = "idle",
  error,
}: WebcamViewProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const handsRef = useRef<HandState[]>(hands);
  handsRef.current = hands;

  useEffect(() => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) {
      return;
    }
    const context = canvas.getContext("2d");
    if (!context) {
      return;
    }

    let raf = 0;
    const draw = () => {
      const width = canvas.width;
      const height = canvas.height;
      context.clearRect(0, 0, width, height);

      // O vídeo é espelhado via CSS (selfie). O MediaPipe roda com
      // selfieMode=true, então as coordenadas já chegam espelhadas e podem
      // ser desenhadas diretamente sobre o vídeo.
      for (const hand of handsRef.current) {
        const points = hand.landmarks ?? hand.fingers.flatMap((finger) => finger.joints);
        if (!points || points.length < 21) {
          continue;
        }
        const isLeft = hand.label === "left";
        context.strokeStyle = isLeft ? "rgba(0, 200, 255, 0.9)" : "rgba(34, 197, 94, 0.9)";
        context.lineWidth = 2;
        context.beginPath();
        for (const [a, b] of HAND_CONNECTIONS) {
          const pa = points[a];
          const pb = points[b];
          if (!pa || !pb) continue;
          context.moveTo(pa.x * width, pa.y * height);
          context.lineTo(pb.x * width, pb.y * height);
        }
        context.stroke();

        context.fillStyle = isLeft ? "#00c8ff" : "#22c55e";
        for (const point of points) {
          context.beginPath();
          context.arc(point.x * width, point.y * height, 3, 0, Math.PI * 2);
          context.fill();
        }

        // Destaca a ponta do indicador (cursor dos gestos).
        const indexTip = points[8];
        if (indexTip) {
          context.strokeStyle = "#ffffff";
          context.lineWidth = 3;
          context.beginPath();
          context.arc(indexTip.x * width, indexTip.y * height, 9, 0, Math.PI * 2);
          context.stroke();
        }
      }

      raf = window.requestAnimationFrame(draw);
    };

    raf = window.requestAnimationFrame(draw);
    void video.play().catch(() => undefined);
    return () => window.cancelAnimationFrame(raf);
  }, [videoRef]);

  return (
    <div style={{ position: "relative", width: "100%", height: "100%", background: "#000", borderRadius: 12, overflow: "hidden", border: "1px solid rgba(0,168,255,0.25)" }}>
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted
        style={{ width: "100%", height: "100%", objectFit: "cover", transform: "scaleX(-1)", opacity: active ? 1 : 0.35 }}
      />
      <canvas ref={canvasRef} width={1280} height={720} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none" }} />

      {!active ? (
        <div style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", background: "rgba(5,7,13,0.72)", textAlign: "center", padding: 16 }}>
          <span className="muted small">
            {status === "requesting"
              ? "Solicitando permissão da câmera..."
              : error || "Clique em \"Iniciar câmera\" para ativar os gestos."}
          </span>
        </div>
      ) : null}

      {active && hands.length === 0 && status === "active" ? (
        <div style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", background: "rgba(5,7,13,0.35)", pointerEvents: "none" }}>
          <span className="muted small">Aguardando detecção de mão...</span>
        </div>
      ) : null}

      {gestureLabel ? (
        <div style={{ position: "absolute", left: 10, bottom: 10, maxWidth: "calc(100% - 20px)" }}>
          <span className="badge" style={{ background: paused ? "rgba(234,179,8,0.9)" : "rgba(0,0,0,0.65)" }}>
            {paused ? "PAUSADO · " : ""}
            {gestureLabel}
          </span>
        </div>
      ) : null}

      {hands.length > 0 ? (
        <div style={{ position: "absolute", right: 10, top: 10 }}>
          <span className="badge">{hands.length} mão(s)</span>
        </div>
      ) : null}
    </div>
  );
}
