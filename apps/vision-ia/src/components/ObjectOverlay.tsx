import { useEffect, useRef } from "react";
import type { Detection } from "../types";
import "./ObjectOverlay.css";

interface ObjectOverlayProps {
  sourceRef: { readonly current: HTMLVideoElement | HTMLImageElement | null };
  detections: Detection[];
  selectedId: number | null;
  visible: boolean;
  objectFit: "cover" | "contain";
  onSelect: (detection: Detection) => void;
}

interface RenderedBox {
  id: number;
  x: number;
  y: number;
  width: number;
  height: number;
  targetX: number;
  targetY: number;
  targetWidth: number;
  targetHeight: number;
  opacity: number;
  targetOpacity: number;
  appearedAt: number;
  scored: number;
  displayName: string;
  detection: Detection;
}

interface HitBox {
  detection: Detection;
  x: number;
  y: number;
  width: number;
  height: number;
  area: number;
}

const PREFERS_REDUCED_MOTION =
  typeof window !== "undefined" &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function roundedRectPath(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
): void {
  const r = Math.max(0, Math.min(radius, width / 2, height / 2));
  context.beginPath();
  context.moveTo(x + r, y);
  context.lineTo(x + width - r, y);
  context.quadraticCurveTo(x + width, y, x + width, y + r);
  context.lineTo(x + width, y + height - r);
  context.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  context.lineTo(x + r, y + height);
  context.quadraticCurveTo(x, y + height, x, y + height - r);
  context.lineTo(x, y + r);
  context.quadraticCurveTo(x, y, x + r, y);
  context.closePath();
}

function getSourceSize(source: HTMLVideoElement | HTMLImageElement | null): {
  width: number;
  height: number;
} {
  if (!source) return { width: 0, height: 0 };
  if (source instanceof HTMLVideoElement) {
    return { width: source.videoWidth, height: source.videoHeight };
  }
  return { width: source.naturalWidth, height: source.naturalHeight };
}

export function ObjectOverlay({
  sourceRef,
  detections,
  selectedId,
  visible,
  objectFit,
  onSelect,
}: ObjectOverlayProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const renderedRef = useRef<Map<number, RenderedBox>>(new Map());
  const hitsRef = useRef<HitBox[]>([]);
  const hoveredIdRef = useRef<number | null>(null);
  const detectionsRef = useRef(detections);
  const selectedIdRef = useRef(selectedId);
  const visibleRef = useRef(visible);
  const onSelectRef = useRef(onSelect);

  detectionsRef.current = detections;
  selectedIdRef.current = selectedId;
  visibleRef.current = visible;
  onSelectRef.current = onSelect;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const context = canvas.getContext("2d");
    if (!context) return;

    let frameId = 0;
    let lastTime = performance.now();
    let lastCssWidth = 0;
    let lastCssHeight = 0;

    const render = (now: number) => {
      frameId = window.requestAnimationFrame(render);
      const dt = Math.min(80, Math.max(16, now - lastTime));
      lastTime = now;

      const rect = canvas.getBoundingClientRect();
      if (rect.width < 2 || rect.height < 2) return;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const targetWidth = Math.round(rect.width * dpr);
      const targetHeight = Math.round(rect.height * dpr);
      if (canvas.width !== targetWidth || canvas.height !== targetHeight) {
        canvas.width = targetWidth;
        canvas.height = targetHeight;
      }
      if (lastCssWidth !== rect.width || lastCssHeight !== rect.height) {
        lastCssWidth = rect.width;
        lastCssHeight = rect.height;
      }

      context.setTransform(dpr, 0, 0, dpr, 0, 0);
      context.clearRect(0, 0, rect.width, rect.height);

      const source = sourceRef.current;
      const sourceSize = getSourceSize(source);
      if (!sourceSize.width || !sourceSize.height) return;

      const scale =
        objectFit === "cover"
          ? Math.max(rect.width / sourceSize.width, rect.height / sourceSize.height)
          : Math.min(rect.width / sourceSize.width, rect.height / sourceSize.height);
      const offsetX = (rect.width - sourceSize.width * scale) / 2;
      const offsetY = (rect.height - sourceSize.height * scale) / 2;

      const activeIds = new Set<number>();
      const currentDetections = visibleRef.current ? detectionsRef.current : [];
      const hasHover = hoveredIdRef.current !== null;
      const hoveredExists = currentDetections.some(
        (detection) => detection.id === hoveredIdRef.current,
      );
      if (hasHover && !hoveredExists) {
        hoveredIdRef.current = null;
      }

      for (const detection of currentDetections) {
        activeIds.add(detection.id);
        const targetX = detection.box.originX * scale + offsetX;
        const targetY = detection.box.originY * scale + offsetY;
        const targetW = detection.box.width * scale;
        const targetH = detection.box.height * scale;

        let rendered = renderedRef.current.get(detection.id);
        if (!rendered) {
          rendered = {
            id: detection.id,
            x: targetX,
            y: targetY,
            width: targetW,
            height: targetH,
            targetX,
            targetY,
            targetWidth: targetW,
            targetHeight: targetH,
            opacity: PREFERS_REDUCED_MOTION ? 1 : 0,
            targetOpacity: 1,
            appearedAt: now,
            scored: detection.score,
            displayName: detection.displayName,
            detection,
          };
          renderedRef.current.set(detection.id, rendered);
        }

        rendered.targetX = targetX;
        rendered.targetY = targetY;
        rendered.targetWidth = targetW;
        rendered.targetHeight = targetH;
        rendered.targetOpacity = 1;
        rendered.scored = detection.score;
        rendered.displayName = detection.displayName;
        rendered.detection = detection;
      }

      for (const rendered of renderedRef.current.values()) {
        if (!activeIds.has(rendered.id)) {
          rendered.targetOpacity = 0;
        }
      }

      const positionEase = PREFERS_REDUCED_MOTION ? 1 : 1 - Math.exp(-dt / 80);
      const opacityEase = PREFERS_REDUCED_MOTION ? 1 : 1 - Math.exp(-dt / 110);

      const hits: HitBox[] = [];

      for (const [id, rendered] of renderedRef.current) {
        rendered.x += (rendered.targetX - rendered.x) * positionEase;
        rendered.y += (rendered.targetY - rendered.y) * positionEase;
        rendered.width += (rendered.targetWidth - rendered.width) * positionEase;
        rendered.height += (rendered.targetHeight - rendered.height) * positionEase;
        rendered.opacity += (rendered.targetOpacity - rendered.opacity) * opacityEase;

        if (rendered.opacity < 0.02 && rendered.targetOpacity === 0) {
          renderedRef.current.delete(id);
          continue;
        }

        const isSelected = selectedIdRef.current === rendered.id;
        const isHovered = hoveredIdRef.current === rendered.id;
        const isDimmed = selectedIdRef.current !== null && !isSelected;

        const baseAlpha = rendered.opacity * (isDimmed ? 0.5 : 1);
        drawBox(context, rendered, baseAlpha, isSelected, isHovered, now);

        if (rendered.targetOpacity > 0.5) {
          hits.push({
            detection: rendered.detection,
            x: rendered.x,
            y: rendered.y,
            width: rendered.width,
            height: rendered.height,
            area: rendered.width * rendered.height,
          });
        }
      }

      hits.sort((a, b) => a.area - b.area);
      hitsRef.current = hits;
      canvas.style.cursor = hits.length > 0 ? "pointer" : "default";
    };

    frameId = window.requestAnimationFrame(render);

    return () => {
      window.cancelAnimationFrame(frameId);
      renderedRef.current.clear();
      hitsRef.current = [];
    };
  }, [objectFit, sourceRef]);

  const hitTest = (event: { clientX: number; clientY: number }): Detection | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;

    for (const hit of hitsRef.current) {
      if (
        x >= hit.x &&
        x <= hit.x + hit.width &&
        y >= hit.y &&
        y <= hit.y + hit.height
      ) {
        return hit.detection;
      }
    }
    return null;
  };

  return (
    <canvas
      ref={canvasRef}
      className="object-overlay"
      style={{ pointerEvents: visible && detections.length > 0 ? "auto" : "none" }}
      role="img"
      aria-label={
        detections.length > 0
          ? `Objetos detectados: ${detections
              .map((detection) => `${detection.displayName} (${Math.round(detection.score * 100)}%)`)
              .join(", ")}. Selecione um objeto pelo painel lateral para acessibilidade.`
          : "Nenhum objeto detectado."
      }
      onPointerMove={(event) => {
        const detection = hitTest(event);
        hoveredIdRef.current = detection?.id ?? null;
      }}
      onPointerLeave={() => {
        hoveredIdRef.current = null;
      }}
      onClick={(event) => {
        const detection = hitTest(event);
        if (detection) {
          onSelectRef.current(detection);
        }
      }}
    />
  );
}

function drawBox(
  context: CanvasRenderingContext2D,
  rendered: RenderedBox,
  alpha: number,
  isSelected: boolean,
  isHovered: boolean,
  now: number,
): void {
  const x = rendered.x;
  const y = rendered.y;
  const width = Math.max(4, rendered.width);
  const height = Math.max(4, rendered.height);
  const radius = Math.min(12, Math.max(4, Math.min(width, height) * 0.08));
  const age = now - rendered.appearedAt;
  const accent = isSelected || isHovered ? 1 : 0.72;
  const borderColor =
    isSelected || isHovered
      ? "rgba(0, 168, 255, 0.98)"
      : `rgba(0, 168, 255, ${0.66 * accent + 0.12})`;

  context.save();
  context.globalAlpha = alpha;

  if (isSelected || isHovered) {
    context.shadowColor = "rgba(0, 168, 255, 0.55)";
    context.shadowBlur = isSelected ? 22 : 14;
  }

  roundedRectPath(context, x, y, width, height, radius);
  context.fillStyle = isSelected
    ? "rgba(0, 168, 255, 0.09)"
    : "rgba(0, 91, 255, 0.06)";
  context.fill();

  context.lineWidth = isSelected ? 2 : 1.2;
  context.strokeStyle = borderColor;
  context.stroke();
  context.shadowBlur = 0;

  const cornerLength = Math.min(18, width * 0.22, height * 0.22);
  context.strokeStyle = isSelected ? "#EAF4FF" : "rgba(0, 168, 255, 0.9)";
  context.lineWidth = isSelected ? 2.6 : 1.9;
  context.lineCap = "round";
  const corners: Array<[number, number, number, number]> = [
    [x, y + radius, x, y],
    [x, y, x + radius, y],
    [x + width - radius, y, x + width, y],
    [x + width, y, x + width, y + radius],
    [x, y + height - radius, x, y + height],
    [x, y + height, x + radius, y + height],
    [x + width - radius, y + height, x + width, y + height],
    [x + width, y + height, x + width, y + height - radius],
  ];

  for (const [x1, y1, x2, y2] of corners) {
    const isHorizontal = Math.abs(y1 - y2) < 0.01;
    const overflow = isHorizontal
      ? Math.min(cornerLength, Math.abs(x2 - x1) + radius)
      : Math.min(cornerLength, Math.abs(y2 - y1) + radius);
    if (overflow <= 0) continue;

    context.beginPath();
    context.moveTo(x1, y1);
    if (isHorizontal) {
      const direction = Math.sign(x2 - x1) || 1;
      context.lineTo(x1 + direction * overflow, y1);
    } else {
      const direction = Math.sign(y2 - y1) || 1;
      context.lineTo(x1, y1 + direction * overflow);
    }
    context.stroke();
  }

  if (!PREFERS_REDUCED_MOTION && age < 620) {
    const progress = age / 620;
    context.globalAlpha = alpha * (1 - progress) * 0.5;
    context.strokeStyle = "#00A8FF";
    context.lineWidth = 1;
    roundedRectPath(
      context,
      x - progress * 9,
      y - progress * 9,
      width + progress * 18,
      height + progress * 18,
      radius + progress * 8,
    );
    context.stroke();
    context.globalAlpha = alpha;
  }

  drawLabel(context, rendered, x, y, width, height, isSelected, isHovered);

  if (isSelected) {
    const pulse = PREFERS_REDUCED_MOTION ? 0.85 : 0.55 + Math.sin(now / 340) * 0.25;
    context.globalAlpha = alpha * pulse;
    context.fillStyle = "#00A8FF";
    context.beginPath();
    context.arc(x + width - 9, y + 9, 2.5, 0, Math.PI * 2);
    context.fill();
  }

  context.restore();
}

function drawLabel(
  context: CanvasRenderingContext2D,
  rendered: RenderedBox,
  x: number,
  y: number,
  width: number,
  height: number,
  isSelected: boolean,
  isHovered: boolean,
): void {
  const label = rendered.displayName;
  const scoreText = `${Math.round(rendered.scored * 100)}%`;
  const fontSize = 11;
  const paddingX = 8;
  const gap = 5;
  const dotSpace = 8;
  const heightLabel = 24;

  context.font = `600 ${fontSize}px "Inter Variable", Inter, system-ui, sans-serif`;
  const labelWidth = context.measureText(label).width;
  context.font = `600 ${fontSize - 1}px "Inter Variable", Inter, system-ui, sans-serif`;
  const scoreWidth = context.measureText(scoreText).width;
  const pillWidth = Math.min(
    260,
    paddingX * 2 + dotSpace + labelWidth + gap + scoreWidth,
  );
  const pillHeight = heightLabel;

  const canvasRect = context.canvas.getBoundingClientRect();
  const fitAbove = y > pillHeight + 8;
  let pillX = x;
  let pillY = fitAbove ? y - pillHeight - 7 : y + 6;

  pillX = Math.max(4, Math.min(pillX, canvasRect.width - pillWidth - 4));
  pillY = Math.max(4, Math.min(pillY, canvasRect.height - pillHeight - 4));

  context.save();
  roundedRectPath(context, pillX, pillY, pillWidth, pillHeight, 7);
  context.fillStyle = isSelected
    ? "rgba(17, 24, 39, 0.94)"
    : "rgba(5, 7, 13, 0.88)";
  context.fill();
  context.lineWidth = 1;
  context.strokeStyle = isSelected
    ? "rgba(0, 168, 255, 0.62)"
    : isHovered
      ? "rgba(0, 168, 255, 0.4)"
      : "rgba(0, 168, 255, 0.18)";
  context.stroke();

  context.fillStyle = "#00A8FF";
  context.beginPath();
  context.arc(pillX + paddingX + 2, pillY + pillHeight / 2, 2.2, 0, Math.PI * 2);
  context.fill();

  const textX = pillX + paddingX + dotSpace;
  context.textBaseline = "middle";
  context.font = `600 ${fontSize}px "Inter Variable", Inter, system-ui, sans-serif`;
  context.fillStyle = "#EAF4FF";
  context.fillText(label, textX, pillY + pillHeight / 2 + 0.5, pillWidth - dotSpace - paddingX * 2 - scoreWidth - gap);

  context.font = `600 ${fontSize - 1}px "Inter Variable", Inter, system-ui, sans-serif`;
  context.fillStyle = isSelected ? "#EAF4FF" : "rgba(234, 244, 255, 0.9)";
  context.textAlign = "right";
  context.fillText(scoreText, pillX + pillWidth - paddingX, pillY + pillHeight / 2 + 0.5);
  context.restore();

  if (isSelected && width > 70) {
    context.save();
    context.font = `500 8px "Inter Variable", Inter, system-ui, sans-serif`;
    context.fillStyle = "rgba(234, 244, 255, 0.8)";
    context.textAlign = "center";
    context.textBaseline = "top";
    context.fillText("SELECIONADO", x + width / 2, Math.min(y + height + 7, context.canvas.getBoundingClientRect().height - 12));
    context.restore();
  }
}
