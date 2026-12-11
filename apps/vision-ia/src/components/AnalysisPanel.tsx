import {
  Camera,
  CircleAlert,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Copy,
  Download,
  ImagePlus,
  KeyRound,
  RefreshCw,
  ScanSearch,
  Sparkles,
  X,
} from "lucide-react";
import type {
  AiHealthState,
  AiRequestState,
  CapturedSubject,
  Detection,
  DetectorStatus,
  ObjectAnalysis,
  SceneView,
} from "../types";
import {
  downloadDataUrl,
  timestampedFilename,
} from "../services/imageService";
import {
  AnalysisMeta,
  AnalysisSkeleton,
  ObjectAnalysisContent,
  SceneAnalysisContent,
  ScoreBar,
} from "./AnalysisContent";
import {
  copyTextToClipboard,
  confidenceLabel,
  formatDateTime,
  formatScore,
  objectAnalysisToText,
  sceneAnalysisToText,
  truncate,
} from "../utils/format";
import "./AnalysisPanel.css";

export type PanelTab = "detections" | "object" | "scene";

type Notify = (
  type: "success" | "error" | "info",
  title: string,
  description?: string,
) => void;

interface AnalysisPanelProps {
  tab: PanelTab;
  onTabChange: (tab: PanelTab) => void;
  detections: Detection[];
  selectedDetectionId: number | null;
  onSelectDetection: (detection: Detection) => void;
  selected: CapturedSubject | null;
  objectState: AiRequestState<ObjectAnalysis>;
  scene: SceneView | null;
  health: AiHealthState;
  detectorStatus: DetectorStatus;
  detectorError: string | null;
  fps: number;
  sourceActive: boolean;
  sourceLabel: string;
  canAnalyzeScene: boolean;
  autoAnalyze: boolean;
  onAnalyzeObject: () => void;
  onIdentifyFreeObject: () => void;
  onCancelObject: () => void;
  onClearObject: () => void;
  onAnalyzeScene: () => void;
  onCancelScene: () => void;
  onClearScene: () => void;
  onRefreshHealth: () => void;
  onRetryDetection: () => void;
  onOpenSettings: () => void;
  onRequestUpload: () => void;
  sheetOpen: boolean;
  onToggleSheet: () => void;
  notify: Notify;
}

function aiConfigured(health: AiHealthState): boolean {
  return health.status === "configured";
}

function AiStatusPill({ health }: { health: AiHealthState }) {
  const presentation = (() => {
    switch (health.status) {
      case "configured":
        return { label: "IA pronta", className: "ai-state ai-state--ready", dot: "status-dot--live" };
      case "not_configured":
        return {
          label: "IA não configurada",
          className: "ai-state ai-state--warning",
          dot: "status-dot--warning",
        };
      case "offline":
        return { label: "Servidor offline", className: "ai-state ai-state--danger", dot: "status-dot--danger" };
      default:
        return { label: "Verificando IA", className: "ai-state", dot: "status-dot--cyan" };
    }
  })();

  return (
    <span
      className={presentation.className}
      title={health.status === "offline" ? health.message : undefined}
    >
      <span className={`status-dot ${presentation.dot}`} aria-hidden="true" />
      {presentation.label}
    </span>
  );
}

function AiUnavailableNotice({
  health,
  onOpenSettings,
  onRefreshHealth,
}: {
  health: AiHealthState;
  onOpenSettings: () => void;
  onRefreshHealth: () => void;
}) {
  if (health.status === "configured" || health.status === "checking") return null;

  if (health.status === "offline") {
    return (
      <div className="callout callout--danger panel-ai-notice">
        <CircleAlert size={16} aria-hidden="true" />
        <div>
          <strong>Servidor de IA indisponível</strong>
          <p>{health.message}</p>
          <button type="button" className="inline-action" onClick={onRefreshHealth}>
            <RefreshCw size={12} aria-hidden="true" />
            Verificar novamente
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="callout callout--warning panel-ai-notice">
      <KeyRound size={16} aria-hidden="true" />
      <div>
        <strong>Análise com IA desativada</strong>
        <p>
          Adicione <code className="code-inline">OPENAI_API_KEY</code> ao arquivo{" "}
          <code className="code-inline">.env</code> do servidor e reinicie o projeto
          para liberar descrições completas.
        </p>
        <button type="button" className="inline-action" onClick={onOpenSettings}>
          Abrir configurações
          <ChevronRight size={12} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

function ErrorState({
  message,
  hint,
  onRetry,
  onOpenSettings,
  onCheckHealth,
  onDismiss,
}: {
  message: string;
  hint?: string;
  onRetry: () => void;
  onOpenSettings?: () => void;
  onCheckHealth?: () => void;
  onDismiss?: () => void;
}) {
  return (
    <div className="panel-error">
      <span className="panel-error__icon">
        <CircleAlert size={20} aria-hidden="true" />
      </span>
      <h3>Não foi possível concluir</h3>
      <p>{message}</p>
      {hint && <p className="panel-error__hint">{hint}</p>}
      <div className="panel-error__actions">
        <button type="button" className="btn btn--secondary btn--sm" onClick={onRetry}>
          <RefreshCw size={14} aria-hidden="true" />
          Tentar novamente
        </button>
        {onCheckHealth && (
          <button type="button" className="btn btn--ghost btn--sm" onClick={onCheckHealth}>
            Verificar IA
          </button>
        )}
        {onOpenSettings && (
          <button type="button" className="btn btn--ghost btn--sm" onClick={onOpenSettings}>
            Configurações
          </button>
        )}
        {onDismiss && (
          <button type="button" className="btn btn--ghost btn--sm" onClick={onDismiss}>
            Fechar
          </button>
        )}
      </div>
    </div>
  );
}

function AnalysisActions({
  onCopy,
  onDownload,
  copyLabel,
  downloadLabel,
}: {
  onCopy: () => void;
  onDownload: () => void;
  copyLabel: string;
  downloadLabel: string;
}) {
  return (
    <div className="analysis-actions">
      <button type="button" className="btn btn--secondary btn--sm" onClick={onCopy}>
        <Copy size={14} aria-hidden="true" />
        {copyLabel}
      </button>
      <button type="button" className="btn btn--ghost btn--sm" onClick={onDownload}>
        <Download size={14} aria-hidden="true" />
        {downloadLabel}
      </button>
    </div>
  );
}

function DetectionsView({
  detections,
  selectedDetectionId,
  onSelectDetection,
  detectorStatus,
  detectorError,
  retryDetection,
  fps,
  sourceActive,
  sourceLabel,
  canAnalyzeScene,
  autoAnalyze,
  health,
  onAnalyzeScene,
  onIdentifyFreeObject,
  onCancelScene,
  onClearScene,
  scene,
  onOpenSettings,
  onRefreshHealth,
  onRequestUpload,
  notify,
}: {
  detections: Detection[];
  selectedDetectionId: number | null;
  onSelectDetection: (detection: Detection) => void;
  detectorStatus: DetectorStatus;
  detectorError: string | null;
  retryDetection: () => void;
  fps: number;
  sourceActive: boolean;
  sourceLabel: string;
  canAnalyzeScene: boolean;
  autoAnalyze: boolean;
  health: AiHealthState;
  onAnalyzeScene: () => void;
  onIdentifyFreeObject: () => void;
  onCancelScene: () => void;
  onClearScene: () => void;
  scene: SceneView | null;
  onOpenSettings: () => void;
  onRefreshHealth: () => void;
  onRequestUpload: () => void;
  notify: Notify;
}) {
  const isScanning = detectorStatus === "ready" && sourceActive;
  const sceneAnalysis =
    scene && scene.state.status === "success" ? scene.state.result : null;

  return (
    <div className="panel-view">
      <div className="scan-status">
        <span className={`status-dot ${isScanning ? "status-dot--live" : "status-dot--cyan"}`} />
        <span className="scan-status__label">{sourceLabel}</span>
        <span className="scan-status__divider" aria-hidden="true" />
        <span className="scan-status__metric">
          {detectorStatus === "loading"
            ? "carregando modelo"
            : detectorStatus === "error"
              ? "detector offline"
              : isScanning
                ? `${detections.length} ${detections.length === 1 ? "objeto" : "objetos"}`
                : "em espera"}
        </span>
        {isScanning && fps > 0 && <span className="scan-status__fps">{fps.toFixed(1)} fps</span>}
      </div>

      <AiUnavailableNotice
        health={health}
        onOpenSettings={onOpenSettings}
        onRefreshHealth={onRefreshHealth}
      />

      {detectorStatus === "loading" && (
        <div className="panel-inline-loading" role="status">
          <span className="spinner" aria-hidden="true" />
          <div>
            <strong>Carregando detector local</strong>
            <p>O modelo de visão está sendo preparado no seu dispositivo.</p>
          </div>
        </div>
      )}

      {detectorStatus === "error" && (
        <div className="callout callout--danger">
          <CircleAlert size={16} aria-hidden="true" />
          <div>
            <strong>O detector não carregou</strong>
            <p>{detectorError ?? "Não foi possível iniciar o modelo local."}</p>
            <button type="button" className="inline-action" onClick={retryDetection}>
              <RefreshCw size={12} aria-hidden="true" />
              Recarregar modelo
            </button>
          </div>
        </div>
      )}

      {detections.length > 0 ? (
        <div className="detection-list">
          <div className="detection-list__head">
            <span>Confiança estimada · toque para analisar</span>
            {autoAnalyze && aiConfigured(health) && (
              <span className="detection-list__auto">automático</span>
            )}
          </div>
          {detections.map((detection, index) => (
            <button
              key={detection.id}
              type="button"
              className={`detection-item ${
                selectedDetectionId === detection.id ? "detection-item--active" : ""
              }`}
              onClick={() => onSelectDetection(detection)}
            >
              <span className="detection-item__index">
                {String(index + 1).padStart(2, "0")}
              </span>
              <span className="detection-item__body">
                <span className="detection-item__row">
                  <strong>{detection.displayName}</strong>
                  <span className="detection-item__score">{formatScore(detection.score)}</span>
                </span>
                <span className="detection-item__meta">
                  {detection.category} · {detection.label}
                </span>
                <ScoreBar score={detection.score} />
              </span>
              <ChevronRight size={15} aria-hidden="true" className="detection-item__chevron" />
            </button>
          ))}
        </div>
      ) : (
        <div className="panel-empty">
          <span className="panel-empty__icon">
            <ScanSearch size={24} aria-hidden="true" />
          </span>
          <h3>
            {detectorStatus === "loading"
              ? "Preparando a visão…"
              : sourceActive
                ? "Nenhum objeto por aqui"
                : "Ative uma fonte de imagem"}
          </h3>
          <p>
            {detectorStatus === "loading"
              ? "Assim que o modelo carregar, os objetos aparecerão nesta lista."
              : sourceActive
                ? "Aproxime o objeto, melhore a iluminação e mantenha a câmera estável. O detector local cobre 80 classes — fone de ouvido, óculos e chaves podem não aparecer. Use a identificação livre com IA abaixo."
                : "Inicie a câmera ou envie uma foto da galeria para começar a detectar objetos."}
          </p>
          {!sourceActive && detectorStatus === "ready" && (
            <button type="button" className="btn btn--secondary btn--sm" onClick={onRequestUpload}>
              <ImagePlus size={14} aria-hidden="true" />
              Enviar imagem
            </button>
          )}
        </div>
      )}

      {sourceActive && aiConfigured(health) && (
        <button
          type="button"
          className="free-object-cta"
          onClick={onIdentifyFreeObject}
        >
          <span className="free-object-cta__icon">
            <Sparkles size={17} aria-hidden="true" />
          </span>
          <span className="free-object-cta__copy">
            <strong>Identificar outro objeto com IA</strong>
            <small>Fone, óculos, chaves e outros fora do catálogo local</small>
          </span>
          <ChevronRight size={16} aria-hidden="true" />
        </button>
      )}

      <div className="scene-cta">
        <div className="scene-cta__copy">
          <span className="scene-cta__eyebrow">Visão ampla</span>
          <h3>Analisar a cena inteira</h3>
          <p>
            Receba um resumo do ambiente, os objetos principais e o contexto da
            imagem em uma única análise.
          </p>
        </div>

        {scene && scene.state.status === "loading" ? (
          <div className="scene-cta__loading">
            <span className="spinner" aria-hidden="true" />
            Analisando cena…
            <button type="button" className="inline-action" onClick={onCancelScene}>
              Cancelar
            </button>
          </div>
        ) : scene && scene.state.status === "error" ? (
          <div className="scene-cta__error">
            <p>{scene.state.message}</p>
            <div className="scene-cta__actions">
              <button type="button" className="btn btn--secondary btn--sm" onClick={onAnalyzeScene}>
                Tentar novamente
              </button>
              <button type="button" className="btn btn--ghost btn--sm" onClick={onClearScene}>
                Descartar
              </button>
            </div>
          </div>
        ) : sceneAnalysis ? (
          <div className="scene-cta__done">
            <p>
              <strong>{sceneAnalysis.titulo}</strong> — {truncate(sceneAnalysis.resumo, 130)}
            </p>
            <div className="scene-cta__actions">
              <button
                type="button"
                className="btn btn--secondary btn--sm"
                onClick={() =>
                  void (async () => {
                    try {
                      await copyTextToClipboard(sceneAnalysisToText(sceneAnalysis));
                      notify("success", "Análise copiada", "O resumo da cena está na área de transferência.");
                    } catch (error) {
                      notify(
                        "error",
                        "Não foi possível copiar",
                        error instanceof Error ? error.message : undefined,
                      );
                    }
                  })()
                }
              >
                <Copy size={14} aria-hidden="true" />
                Copiar análise
              </button>
              <button type="button" className="btn btn--ghost btn--sm" onClick={onAnalyzeScene}>
                <RefreshCw size={14} aria-hidden="true" />
                Nova análise
              </button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            className="btn btn--secondary btn--sm scene-cta__button"
            onClick={onAnalyzeScene}
            disabled={!canAnalyzeScene}
            title={!canAnalyzeScene ? "Ative a câmera ou envie uma imagem primeiro." : undefined}
          >
            <Sparkles size={14} aria-hidden="true" />
            Analisar cena com IA
          </button>
        )}
      </div>

      <p className="panel-privacy">
        O vídeo é processado localmente. Apenas a imagem escolhida para análise é
        enviada ao servidor de IA.
      </p>
    </div>
  );
}

function ObjectView({
  subject,
  state,
  health,
  onAnalyze,
  onCancel,
  onClear,
  onOpenSettings,
  onRefreshHealth,
  notify,
}: {
  subject: CapturedSubject;
  state: AiRequestState<ObjectAnalysis>;
  health: AiHealthState;
  onAnalyze: () => void;
  onCancel: () => void;
  onClear: () => void;
  onOpenSettings: () => void;
  onRefreshHealth: () => void;
  notify: Notify;
}) {
  const successState = state.status === "success" ? state : null;
  const analysis = successState?.result ?? null;

  return (
    <div className="panel-view">
      <div className="subject-card">
        <div className="subject-card__media">
          <img src={subject.image} alt={`Recorte de ${subject.displayName}`} />
        </div>
        <div className="subject-card__info">
          <span className="subject-card__eyebrow">Objeto selecionado</span>
          <h3>{subject.displayName}</h3>
          <div className="subject-card__chips">
            <span className="pill">{subject.category}</span>
            <span className="pill pill--cyan">{formatScore(subject.score)}</span>
          </div>
          <span className="subject-card__source">
            <Camera size={11} aria-hidden="true" />
            {subject.source === "camera" ? "capturado da câmera" : "recorte da imagem"}
          </span>
        </div>
        <button
          type="button"
          className="subject-card__close"
          onClick={onClear}
          aria-label="Fechar objeto e voltar às detecções"
        >
          <X size={15} aria-hidden="true" />
        </button>
      </div>

      <AiUnavailableNotice
        health={health}
        onOpenSettings={onOpenSettings}
        onRefreshHealth={onRefreshHealth}
      />

      {state.status === "idle" && (
        <div className="analysis-cta">
          <span className="analysis-cta__icon">
            <Sparkles size={21} aria-hidden="true" />
          </span>
          <h3>Revele os detalhes deste objeto</h3>
          <p>
            A IA descreve função, materiais, componentes, curiosidades e contexto
            histórico a partir do recorte selecionado.
          </p>
          <button type="button" className="btn btn--primary btn--block" onClick={onAnalyze}>
            <Sparkles size={16} aria-hidden="true" />
            Gerar análise com IA
          </button>
        </div>
      )}

      {state.status === "loading" && (
        <>
          <AnalysisSkeleton label="Analisando o objeto…" />
          <button type="button" className="btn btn--ghost btn--sm btn--block" onClick={onCancel}>
            Cancelar análise
          </button>
        </>
      )}

      {state.status === "error" && (
        <ErrorState
          message={state.message}
          hint={
            state.code === "AI_NOT_CONFIGURED"
              ? "A chave da OpenAI é configurada no servidor, nunca no navegador."
              : undefined
          }
          onRetry={onAnalyze}
          onOpenSettings={onOpenSettings}
          onCheckHealth={onRefreshHealth}
          onDismiss={onClear}
        />
      )}

      {successState && analysis && (
        <>
          <AnalysisMeta
            model={successState.model}
            elapsedMs={successState.elapsedMs}
            confidence={confidenceLabel(analysis.confiancaAnalise)}
          />
          <ObjectAnalysisContent analysis={analysis} />
          <AnalysisActions
            onCopy={() => {
              void (async () => {
                try {
                  await copyTextToClipboard(objectAnalysisToText(analysis));
                  notify("success", "Análise copiada", "Todo o conteúdo está na área de transferência.");
                } catch (error) {
                  notify(
                    "error",
                    "Não foi possível copiar",
                    error instanceof Error ? error.message : undefined,
                  );
                }
              })();
            }}
            onDownload={() => {
              downloadDataUrl(subject.image, timestampedFilename("visual-ai-objeto"));
              notify("success", "Imagem baixada", "O recorte do objeto foi salvo.");
            }}
            copyLabel="Copiar análise"
            downloadLabel="Baixar recorte"
          />
          <button type="button" className="btn btn--ghost btn--sm btn--block" onClick={onAnalyze}>
            <RefreshCw size={14} aria-hidden="true" />
            Gerar outra análise
          </button>
        </>
      )}
    </div>
  );
}

function SceneAnalysisView({
  scene,
  health,
  onAnalyze,
  onCancel,
  onClear,
  onOpenSettings,
  onRefreshHealth,
  notify,
}: {
  scene: SceneView | null;
  health: AiHealthState;
  onAnalyze: () => void;
  onCancel: () => void;
  onClear: () => void;
  onOpenSettings: () => void;
  onRefreshHealth: () => void;
  notify: Notify;
}) {
  const successState = scene?.state.status === "success" ? scene.state : null;
  const sceneAnalysis = successState?.result ?? null;

  if (!scene) {
    return (
      <div className="panel-view">
        <div className="panel-empty panel-empty--scene">
          <span className="panel-empty__icon">
            <Sparkles size={24} aria-hidden="true" />
          </span>
          <h3>Uma leitura completa do ambiente</h3>
          <p>
            A análise de cena captura o quadro atual e descreve o contexto, os
            objetos principais e curiosidades — sem enviar vídeo contínuo.
          </p>
          <button type="button" className="btn btn--primary btn--sm" onClick={onAnalyze}>
            <Sparkles size={14} aria-hidden="true" />
            Analisar cena
          </button>
        </div>
        <AiUnavailableNotice
          health={health}
          onOpenSettings={onOpenSettings}
          onRefreshHealth={onRefreshHealth}
        />
      </div>
    );
  }

  return (
    <div className="panel-view">
      <div className="scene-preview">
        <img src={scene.image} alt="Cena capturada para análise" />
        <div className="scene-preview__overlay">
          <span className="pill pill--cyan">Cena capturada</span>
          <span className="scene-preview__time">{formatDateTime(scene.createdAt)}</span>
          <button
            type="button"
            className="scene-preview__close"
            onClick={onClear}
            aria-label="Descartar cena"
          >
            <X size={15} aria-hidden="true" />
          </button>
        </div>
      </div>

      <AiUnavailableNotice
        health={health}
        onOpenSettings={onOpenSettings}
        onRefreshHealth={onRefreshHealth}
      />

      {scene.state.status === "loading" && (
        <>
          <AnalysisSkeleton label="Analisando a cena…" />
          <button type="button" className="btn btn--ghost btn--sm btn--block" onClick={onCancel}>
            Cancelar análise
          </button>
        </>
      )}

      {scene.state.status === "idle" && (
        <div className="analysis-cta">
          <span className="analysis-cta__icon">
            <Sparkles size={21} aria-hidden="true" />
          </span>
          <h3>Analisar esta cena</h3>
          <p>Descreva o contexto geral, os objetos principais e curiosidades.</p>
          <button type="button" className="btn btn--primary btn--block" onClick={onAnalyze}>
            <Sparkles size={16} aria-hidden="true" />
            Gerar análise da cena
          </button>
        </div>
      )}

      {scene.state.status === "error" && (
        <ErrorState
          message={scene.state.message}
          onRetry={onAnalyze}
          onOpenSettings={onOpenSettings}
          onCheckHealth={onRefreshHealth}
          onDismiss={onClear}
        />
      )}

      {successState && sceneAnalysis && (
        <>
          <AnalysisMeta
            model={successState.model}
            elapsedMs={successState.elapsedMs}
            confidence={confidenceLabel(sceneAnalysis.objetos[0]?.confianca ?? "baixa")}
          />
          <SceneAnalysisContent analysis={sceneAnalysis} />
          <AnalysisActions
            onCopy={() => {
              void (async () => {
                try {
                  await copyTextToClipboard(sceneAnalysisToText(sceneAnalysis));
                  notify("success", "Análise copiada", "O conteúdo da cena está na área de transferência.");
                } catch (error) {
                  notify(
                    "error",
                    "Não foi possível copiar",
                    error instanceof Error ? error.message : undefined,
                  );
                }
              })();
            }}
            onDownload={() => {
              downloadDataUrl(scene.image, timestampedFilename("visual-ai-cena"));
              notify("success", "Imagem baixada", "A captura da cena foi salva.");
            }}
            copyLabel="Copiar análise"
            downloadLabel="Baixar imagem"
          />
          <button type="button" className="btn btn--ghost btn--sm btn--block" onClick={onAnalyze}>
            <RefreshCw size={14} aria-hidden="true" />
            Analisar novamente
          </button>
        </>
      )}
    </div>
  );
}

export function AnalysisPanel({
  tab,
  onTabChange,
  detections,
  selectedDetectionId,
  onSelectDetection,
  selected,
  objectState,
  scene,
  health,
  detectorStatus,
  detectorError,
  fps,
  sourceActive,
  sourceLabel,
  canAnalyzeScene,
  autoAnalyze,
  onAnalyzeObject,
  onIdentifyFreeObject,
  onCancelObject,
  onClearObject,
  onAnalyzeScene,
  onCancelScene,
  onClearScene,
  onRefreshHealth,
  onRetryDetection,
  onOpenSettings,
  onRequestUpload,
  sheetOpen,
  onToggleSheet,
  notify,
}: AnalysisPanelProps) {
  const activeTab: PanelTab =
    tab === "object" && !selected ? "detections" : tab === "scene" && !scene ? "detections" : tab;

  const heading =
    activeTab === "object" && selected
      ? {
          eyebrow: "Objeto selecionado",
          title: selected.displayName,
        }
      : activeTab === "scene"
        ? { eyebrow: "Visão ampla", title: "Análise da cena" }
        : { eyebrow: "Painel de análise", title: "Objetos na cena" };

  return (
    <aside className={`analysis-panel ${sheetOpen ? "is-open" : ""}`}>
      <button
        type="button"
        className="panel-sheet-handle"
        onClick={onToggleSheet}
        aria-expanded={sheetOpen}
        aria-label={sheetOpen ? "Recolher painel de análise" : "Expandir painel de análise"}
      >
        <span className="panel-sheet-handle__bar" aria-hidden="true" />
        <span className="panel-sheet-handle__label">Análise e detecções</span>
        {detections.length > 0 && (
          <span className="panel-sheet-handle__count">{detections.length}</span>
        )}
        {sheetOpen ? (
          <ChevronDown size={16} aria-hidden="true" />
        ) : (
          <ChevronUp size={16} aria-hidden="true" />
        )}
      </button>

      <header className="panel-head">
        <div className="panel-head__row">
          <div className="panel-head__copy">
            <p className="panel-head__eyebrow">{heading.eyebrow}</p>
            <h2>{heading.title}</h2>
          </div>
          <AiStatusPill health={health} />
        </div>

        <div className="panel-tabs" role="tablist" aria-label="Seções do painel">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "detections"}
            className={activeTab === "detections" ? "is-active" : ""}
            onClick={() => onTabChange("detections")}
          >
            Detecções
            <span>{detections.length}</span>
          </button>
          {selected && (
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "object"}
              className={activeTab === "object" ? "is-active" : ""}
              onClick={() => onTabChange("object")}
            >
              Objeto
            </button>
          )}
          {scene && (
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "scene"}
              className={activeTab === "scene" ? "is-active" : ""}
              onClick={() => onTabChange("scene")}
            >
              Cena
            </button>
          )}
        </div>
      </header>

      <div className="panel-scroll">
        {activeTab === "detections" && (
          <DetectionsView
            detections={detections}
            selectedDetectionId={selectedDetectionId}
            onSelectDetection={onSelectDetection}
            detectorStatus={detectorStatus}
            detectorError={detectorError}
            retryDetection={onRetryDetection}
            fps={fps}
            sourceActive={sourceActive}
            sourceLabel={sourceLabel}
            canAnalyzeScene={canAnalyzeScene}
            autoAnalyze={autoAnalyze}
            health={health}
            onAnalyzeScene={onAnalyzeScene}
            onIdentifyFreeObject={onIdentifyFreeObject}
            onCancelScene={onCancelScene}
            onClearScene={onClearScene}
            scene={scene}
            onOpenSettings={onOpenSettings}
            onRefreshHealth={onRefreshHealth}
            onRequestUpload={onRequestUpload}
            notify={notify}
          />
        )}

        {activeTab === "object" && selected && (
          <ObjectView
            subject={selected}
            state={objectState}
            health={health}
            onAnalyze={onAnalyzeObject}
            onCancel={onCancelObject}
            onClear={onClearObject}
            onOpenSettings={onOpenSettings}
            onRefreshHealth={onRefreshHealth}
            notify={notify}
          />
        )}

        {activeTab === "scene" && (
          <SceneAnalysisView
            scene={scene}
            health={health}
            onAnalyze={onAnalyzeScene}
            onCancel={onCancelScene}
            onClear={onClearScene}
            onOpenSettings={onOpenSettings}
            onRefreshHealth={onRefreshHealth}
            notify={notify}
          />
        )}
      </div>
    </aside>
  );
}
