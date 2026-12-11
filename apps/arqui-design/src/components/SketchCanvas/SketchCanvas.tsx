import { useEffect, useRef } from "react";
import type { SketchStroke } from "../../types/project";

export interface GesturePoint {
  x: number;
  y: number;
  down: boolean;
}

export interface SketchCanvasProps {
  strokes: SketchStroke[];
  currentStroke: SketchStroke | null;
  tool: SketchStroke["tool"] | "select";
  color: string;
  width: number;
  onStrokeStart: (stroke: SketchStroke) => void;
  onStrokeAdd: (point: { x: number; y: number }) => void;
  onStrokeEnd: () => void;
  /** Cursor controlado por gestos (coordenadas normalizadas 0..1). */
  pointer?: GesturePoint | null;
  selectedId?: string | null;
  onSelect?: (id: string | null) => void;
}

export default function SketchCanvas(props: SketchCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const propsRef = useRef(props);
  propsRef.current = props;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) {
      return;
    }
    const context = canvas.getContext("2d");
    if (!context) {
      return;
    }
    context.clearRect(0, 0, canvas.width, canvas.height);

    const drawStroke = (stroke: SketchStroke) => {
      if (stroke.points.length < 2) {
        return;
      }
      context.save();
      if (stroke.id === props.selectedId) {
        context.shadowColor = "rgba(0,168,255,0.9)";
        context.shadowBlur = 12;
      }
      context.strokeStyle = stroke.color;
      context.lineWidth = stroke.width;
      context.lineCap = "round";
      context.lineJoin = "round";
      context.beginPath();
      context.moveTo(stroke.points[0].x, stroke.points[0].y);
      stroke.points.forEach((p) => context.lineTo(p.x, p.y));
      context.stroke();
      context.restore();
    };

    props.strokes.forEach(drawStroke);

    if (props.currentStroke) {
      drawStroke(props.currentStroke);
    }

    // Cursor da mão: mostra onde o gesto está apontando e se a pinça está ativa.
    if (props.pointer) {
      const { x, y, down } = props.pointer;
      const cx = x * canvas.width;
      const cy = y * canvas.height;
      context.save();
      context.strokeStyle = down ? "#22c55e" : "#00a8ff";
      context.fillStyle = down ? "rgba(34,197,94,0.9)" : "rgba(0,168,255,0.85)";
      context.lineWidth = down ? 4 : 3;
      context.beginPath();
      context.arc(cx, cy, down ? 14 : 11, 0, Math.PI * 2);
      context.stroke();
      context.beginPath();
      context.arc(cx, cy, down ? 5 : 3, 0, Math.PI * 2);
      context.fill();
      context.globalAlpha = 0.55;
      context.beginPath();
      context.moveTo(cx - 20, cy);
      context.lineTo(cx + 20, cy);
      context.moveTo(cx, cy - 20);
      context.lineTo(cx, cy + 20);
      context.stroke();
      context.restore();
    }
  }, [props.strokes, props.currentStroke, props.pointer, props.selectedId]);

  const getPosition = (event: React.PointerEvent<HTMLCanvasElement>): { x: number; y: number } => {
    const canvas = canvasRef.current;
    if (!canvas) {
      return { x: 0, y: 0 };
    }
    const rect = canvas.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * canvas.width;
    const y = ((event.clientY - rect.top) / rect.height) * canvas.height;
    return { x, y };
  };

  const handlePointerDown = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (event.button !== 0) {
      return;
    }
    const position = getPosition(event);
    if (props.tool === "select") {
      // Seleção simples: encontra o traço mais próximo do clique.
      let best: { id: string; distance: number } | null = null;
      for (const stroke of props.strokes) {
        for (const point of stroke.points) {
          const distance = Math.hypot(point.x - position.x, point.y - position.y);
          if (distance <= Math.max(12, stroke.width) && (!best || distance < best.distance)) {
            best = { id: stroke.id, distance };
          }
        }
      }
      props.onSelect?.(best?.id ?? null);
      return;
    }
    const stroke: SketchStroke = {
      id: `stroke-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      tool: props.tool,
      points: [position],
      color: props.color,
      width: props.width,
      createdAt: Date.now(),
    };
    props.onStrokeStart(stroke);
    drawingRef.current = true;
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) {
      return;
    }
    const position = getPosition(event);
    props.onStrokeAdd(position);
  };

  const handlePointerUp = () => {
    if (!drawingRef.current) {
      return;
    }
    drawingRef.current = false;
    props.onStrokeEnd();
  };

  return (
    <canvas
      ref={canvasRef}
      data-testid="sketch-canvas"
      width={1280}
      height={720}
      style={{ width: "100%", height: "100%", touchAction: "none", cursor: "crosshair", display: "block" }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
    />
  );
}
