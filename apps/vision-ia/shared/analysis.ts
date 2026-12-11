export type AnalysisConfidence = "alta" | "media" | "baixa";

/**
 * Estados honestos de processamento usados pela interface.
 * "partial" indica que a análise principal terminou, mas uma etapa opcional
 * (pesquisa de preços, fontes ou chat) falhou e não deve derrubar o restante.
 */
export type ProcessingState =
  | "idle"
  | "detecting"
  | "capturing"
  | "analyzing"
  | "saving"
  | "searching"
  | "ready"
  | "partial"
  | "error";

export type IdentificationStatus =
  | "confirmed"
  | "probable"
  | "uncertain"
  | "unidentified";

export interface ObjectAnalysis {
  objetoIdentificado: boolean;
  /** Estado de identificação para a UI (confiável/provável/incerto/não identificado). */
  statusIdentificacao: IdentificationStatus;
  nome: string;
  categoria: string;
  confiancaAnalise: AnalysisConfidence;
  descricao: string;
  funcao: string;
  comoFunciona: string;
  caracteristicas: string[];
  materiais: string[];
  marcasModelos: string[];
  componentes: string[];
  curiosidades: string[];
  aplicacoes: string[];
  historia: string;
  avisoIncerteza: string;
  /** Explicação curta de por que a identificação foi confirmada/incerta. */
  motivoStatus?: string;
  /** Rótulo do detector local (quando houver), para transparência. */
  rotuloLocal?: string;
}

export interface SceneObject {
  nome: string;
  categoria: string;
  descricao: string;
  confianca: AnalysisConfidence;
}

export interface SceneAnalysis {
  objetoIdentificado: boolean;
  titulo: string;
  resumo: string;
  objetos: SceneObject[];
  contexto: string;
  curiosidades: string[];
  avisoIncerteza: string;
}

export interface AnalyzeRequest {
  kind: "object" | "scene";
  /** Imagem principal (recorte do objeto quando houver). */
  image: string;
  /** Imagem de contexto opcional (quadro completo) para ajudar a desambiguar. */
  contextImage?: string;
  detection?: {
    label: string;
    score: number;
  };
  /** Correção do usuário quando a identificação anterior estava errada. */
  correction?: string;
}

export interface AnalyzeMeta {
  model: string;
  elapsedMs: number;
}

export type AnalysisResponse =
  | { kind: "object"; analysis: ObjectAnalysis; meta: AnalyzeMeta }
  | { kind: "scene"; analysis: SceneAnalysis; meta: AnalyzeMeta };

export interface PlatformCapabilities {
  supabase: boolean;
  storage: boolean;
  search: boolean;
  searchProvider: string;
  chat: boolean;
}

export interface HealthResponse {
  ok: true;
  version: string;
  ai: {
    configured: boolean;
    provider: string;
    model: string;
  };
  detector: {
    local: true;
    model: string;
    classes: number;
  };
  features?: PlatformCapabilities;
  timestamp: string;
}

export interface SourceReference {
  title: string;
  url: string;
  publisher?: string;
  snippet?: string;
  accessedAt: string;
}

export interface PriceOffer {
  id: string;
  title: string;
  store: string;
  price: number | null;
  currency: string;
  condition: "novo" | "usado" | "recondicionado" | "nao_informado";
  availability: "em_estoque" | "esgotado" | "nao_informado";
  url: string;
  source: string;
  observedAt: string;
  snippet?: string;
}

export interface PriceComparison {
  min: number;
  max: number;
  median: number;
  currency: string;
  sampleSize: number;
}

export type PriceSearchStatus = "ok" | "empty" | "unconfigured" | "error";

export interface PriceSearchResult {
  status: PriceSearchStatus;
  query: string;
  provider: string;
  searchedAt: string;
  offers: PriceOffer[];
  comparison: PriceComparison | null;
  sources: SourceReference[];
  message?: string;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  createdAt: string;
  sources?: SourceReference[];
}

export interface ObjectChatRequest {
  analysisId?: string;
  analysis?: ObjectAnalysis;
  title?: string;
  message: string;
  research?: boolean;
}

export interface ObjectChatResponse {
  threadId: string | null;
  model: string;
  reply: ChatMessage;
  sources: SourceReference[];
  persisted: boolean;
}

export interface StoredAnalysisRecord {
  id: string;
  kind: "object" | "scene";
  title: string;
  category: string;
  summary: string;
  imageUrl: string | null;
  confidence: number | null;
  model: string;
  analysis: ObjectAnalysis | SceneAnalysis;
  createdAt: string;
  sources: SourceReference[];
}

export interface ApiErrorResponse {
  error: {
    code: string;
    message: string;
  };
}
