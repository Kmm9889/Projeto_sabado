import type { CreatedObject, SketchStroke } from "../../types/project";
import { createObjectFromStroke } from "../creation/objectFactory";

/**
 * Cliente das formas compartilhadas entre ArquiDesign e ArquiBuild.
 *
 * O navegador nunca fala diretamente com o Supabase: todas as chamadas vão
 * para a API interna (scripts/shared-api.mjs), que guarda a chave secreta no
 * servidor. O Vite faz o proxy de /shared -> /api da API compartilhada.
 */
const BASE = "/shared";

export interface SharedForm {
  id: string;
  projectId: string;
  objectId: string;
  name: string;
  kind: string;
  mode?: "2d" | "3d" | null;
  /** Geometria completa, no formato que o ArquiBuild reconstruir. */
  geometry: { object: CreatedObject };
  coordinates: { x: number; y: number; z: number };
  dimensions: { x: number; y: number; z: number };
  reconstruction?: {
    primitives?: unknown[];
    strokes?: SketchStroke[];
  };
  project?: { id?: string; name?: string };
  thumbnail?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PushResult {
  saved: number;
  storage: "supabase" | "local";
}

export interface ListResult {
  forms: SharedForm[];
  storage: "supabase" | "local";
}

function objectToSharedFormData(
  object: CreatedObject,
  project: { id: string; name: string },
  objectId = object.id
): SharedForm {
  const now = new Date().toISOString();
  return {
    id: `${project.id}::${objectId}`,
    projectId: project.id,
    objectId,
    name: object.name || "Forma sem nome",
    kind: object.kind || "primitive",
    mode: "3d",
    geometry: { object },
    coordinates: object.position,
    dimensions: object.scale,
    reconstruction: {
      primitives: object.primitives || [],
      strokes: object.strokes || [],
    },
    project: { id: project.id, name: project.name },
    thumbnail: null,
    createdAt: object.createdAt ? new Date(object.createdAt).toISOString() : now,
    updatedAt: now,
  };
}

export function objectToSharedForm(
  object: CreatedObject,
  project: { id: string; name: string }
): SharedForm {
  return objectToSharedFormData(object, project);
}

/**
 * Converte um traço 2D (feito com o mouse ou com o gesto de pinça) em uma
 * forma 3D extrudada, pronta para ser reconstruída no ArquiBuild.
 */
export function strokeToSharedForm(
  stroke: SketchStroke,
  project: { id: string; name: string }
): SharedForm {
  const object = createObjectFromStroke(stroke, `${project.name} — traço`);
  const form = objectToSharedFormData(object, project, stroke.id);
  form.mode = "2d";
  return form;
}

async function readError(response: Response): Promise<string> {
  try {
    const text = await response.text();
    if (!text) return `HTTP ${response.status}`;
    try {
      const parsed = JSON.parse(text) as { error?: string };
      return parsed.error || text.slice(0, 300);
    } catch {
      return text.slice(0, 300);
    }
  } catch {
    return `HTTP ${response.status}`;
  }
}

export async function pushSharedForms(forms: SharedForm[]): Promise<PushResult> {
  if (forms.length === 0) {
    return { saved: 0, storage: "local" };
  }
  let response: Response;
  try {
    response = await fetch(`${BASE}/forms`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ forms }),
    });
  } catch {
    throw new Error("API compartilhada indisponível. Execute o sistema com `npm run dev`.");
  }
  if (!response.ok) {
    throw new Error(await readError(response));
  }
  const payload = (await response.json()) as { saved?: number; storage?: string };
  return {
    saved: Number(payload.saved ?? forms.length),
    storage: payload.storage === "supabase" ? "supabase" : "local",
  };
}

export async function listSharedForms(): Promise<ListResult> {
  let response: Response;
  try {
    response = await fetch(`${BASE}/forms`, { cache: "no-store" });
  } catch {
    throw new Error("API compartilhada indisponível.");
  }
  if (!response.ok) {
    throw new Error(await readError(response));
  }
  const payload = (await response.json()) as { forms?: SharedForm[]; storage?: string };
  return {
    forms: Array.isArray(payload.forms) ? payload.forms : [],
    storage: payload.storage === "supabase" ? "supabase" : "local",
  };
}
