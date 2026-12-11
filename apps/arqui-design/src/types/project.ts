export interface SketchStroke {
  id: string;
  tool: "pen" | "line" | "circle" | "triangle" | "square" | "free";
  points: Array<{ x: number; y: number }>;
  color: string;
  width: number;
  createdAt: number;
}

export type PrimitiveKind =
  | "box"
  | "sphere"
  | "cylinder"
  | "cone"
  | "torus"
  | "pyramid"
  | "extrusion";

export interface ShapePrimitive {
  id: string;
  kind: PrimitiveKind;
  position: { x: number; y: number; z: number };
  rotation: { x: number; y: number; z: number };
  scale: { x: number; y: number; z: number };
  color: string;
  opacity: number;
  /** Pontos (2D) usados para reconstruir uma extrusão no ArquiBuild. */
  extrusionPoints?: Array<{ x: number; y: number }>;
  /** Profundidade da extrusão. */
  extrusionDepth?: number;
}

export interface CreatedObject {
  id: string;
  name: string;
  kind: "sketch" | "primitive" | "assembled" | "extrusion";
  strokes?: SketchStroke[];
  primitives: ShapePrimitive[];
  color: string;
  position: { x: number; y: number; z: number };
  rotation: { x: number; y: number; z: number };
  scale: { x: number; y: number; z: number };
  visible: boolean;
  createdAt: number;
}

export interface ProjectDocument {
  version: number;
  strokes: SketchStroke[];
  objects: CreatedObject[];
  background: string;
}

export interface ProjectData {
  id: string;
  name: string;
  mode: "2d" | "3d";
  createdAt: number;
  updatedAt: number;
  /** Documento no formato atual (usado pelo Estúdio). */
  document?: ProjectDocument;
  thumbnailDataUrl?: string;
  /** Campos legados mantidos para compatibilidade com projetos já salvos. */
  strokes?: SketchStroke[];
  objects?: CreatedObject[];
  colors?: string[];
}
