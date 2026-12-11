import { useEffect } from "react";
import {
  Camera,
  Check,
  CircleAlert,
  Copy,
  Download,
  ScanLine,
  Sparkles,
  X,
} from "lucide-react";
import type {
  AiRequestState,
  ObjectAnalysis,
  SceneAnalysis,
} from "../types";
import { copyTextToClipboard, formatScore } from "../utils/format";
import { ResultTabs } from "./ResultTabs";
import "./RevealScreen.css";

export interface RevealSection {
  label: string;
  text: string;
}

export interface RevealData {
  kind: "object" | "scene";
  phase: "capturing" | "reveal";
  image: string;
  fit?: "cover" | "contain";
  eyebrow: string;
  title: string;
  subtitle?: string;
  category?: string;
  score?: number;
  freeObject?: boolean;
  uncertain?: boolean;
  meta?: string;
  analysisText?: string;
  sections: RevealSection[];
  analysis?: ObjectAnalysis | SceneAnalysis;
  analysisId?: string | null;
  cloudAvailable?: boolean;
  state: AiRequestState<ObjectAnalysis> | AiRequestState<SceneAnalysis>;
}

type Notify = (
  type: "success" | "error" | "info",
  title: string,
  description?: string,
) => void;

interface RevealScreenProps {
  data: RevealData | null;
  onClose: () => void;
  onAnalyze: () => void;
  onCancel: () => void;
  onDownload: () => void;
  onOpenAuth: () => void;
  notify: Notify;
}

export function RevealScreen({
  data,
  onClose,
  onAnalyze,
  onCancel,
  onDownload,
  onOpenAuth,
  notify,
}: RevealScreenProps) {
  useEffect(() => {
    if (!data) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [data, onClose]);

  if (!data) return null;

  if (data.phase === "capturing") {
    return (
      <div className="reveal-capture" role="status" aria-live="polite">
        <div
          className="reveal-capture__ghost"
          style={{ backgroundImage: `url(${data.image})` }}
        />
        <div className="reveal-capture__frame">
          <span className="reveal-capture__icon">
            <ScanLine size={22} aria-hidden="true" />
          </span>
          <strong>Preparando a análise</strong>
          <span>Ajustando o recorte para identificação</span>
          <span className="spinner" aria-hidden="true" />
        </div>
      </div>
    );
  }

  const status = data.state.status;
  const success = status === "success" ? data.state : null;
  const analyzing = status === "loading";

  const stateLabel =
    status === "loading"
      ? "Analisando"
      : status === "error"
        ? "Falha na análise"
        : status === "success"
          ? data.uncertain
            ? "Identificação incerta"
            : "Análise concluída"
          : "Pronto para revelar";

  const handleCopy = () => {
    if (!data.analysisText) return;
    void copyTextToClipboard(data.analysisText)
      .then(() =>
        notify("success", "Análise copiada", "O conteúdo está na área de transferência."),
      )
      .catch((error: unknown) =>
        notify(
          "error",
          "Não foi possível copiar",
          error instanceof Error ? error.message : undefined,
        ),
      );
  };

  return (
    <div className="reveal-backdrop" onMouseDown={onClose}>
      <section
        className="reveal"
        role="dialog"
        aria-modal="true"
        aria-label={`Análise: ${data.title}`}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <header className="reveal__topbar">
          <div className="reveal__brand">
            <span className="reveal__brand-mark">
              <ScanLine size={15} aria-hidden="true" />
            </span>
            <span>VISUAL AI</span>
            <span className="reveal__brand-divider" aria-hidden="true" />
            <span className="reveal__brand-sub">ANÁLISE DO OBJETO</span>
          </div>
          <div className="reveal__topbar-actions">
            <span className={`reveal__status reveal__status--${status}`}>
              <span
                className={`status-dot ${
                  status === "error"
                    ? "status-dot--danger"
                    : status === "success"
                      ? "status-dot--live"
                      : "status-dot--cyan"
                }`}
                aria-hidden="true"
              />
              {stateLabel}
            </span>
            <button
              type="button"
              className="reveal__close"
              onClick={onClose}
              aria-label="Fechar análise"
            >
              <X size={18} aria-hidden="true" />
            </button>
          </div>
        </header>

        <div className="reveal__body">
          <div className="reveal__media">
            <div
              className={`reveal__image-wrap ${
                data.fit === "contain" ? "reveal__image-wrap--contain" : ""
              }`}
            >
              <img
                className="reveal__image"
                src={data.image}
                alt={`Imagem analisada: ${data.title}`}
              />
              <span className="reveal__print-tag">
                <Camera size={12} aria-hidden="true" />
                {data.freeObject ? "RECORTE PARA ANÁLISE" : "OBJETO SELECIONADO"}
              </span>
              {typeof data.score === "number" && (
                <div className="reveal__confidence">
                  <span>CONFIANÇA DA DETECÇÃO LOCAL</span>
                  <strong>{formatScore(data.score)}</strong>
                  <div className="reveal__confidence-bar">
                    <span style={{ width: `${Math.min(100, data.score * 100)}%` }} />
                  </div>
                </div>
              )}
              <div className="reveal__caption">
                <span className="reveal__caption-eyebrow">
                  <span className="reveal__caption-dot" aria-hidden="true" />
                  {data.eyebrow}
                </span>
                <h2 className="reveal__headline">{data.title}</h2>
                {data.subtitle && <p>{data.subtitle}</p>}
                <div className="reveal__chips">
                  {data.category && <span>{data.category}</span>}
                  {data.uncertain && (
                    <span className="reveal__chip--warn">verifique a imagem</span>
                  )}
                  <span>{data.freeObject ? "análise por IA" : "detecção local"}</span>
                  {data.meta && <span>{data.meta}</span>}
                </div>
              </div>
            </div>

            <div className="reveal__media-note">
              <strong>Como interpretar</strong>
              <p>
                A detecção local indica a classe provável. A análise abaixo é gerada
                por IA a partir do recorte e pode errar; confirme marcas, modelos e
                preços nas fontes indicadas.
              </p>
            </div>
          </div>

          <aside className="reveal__info">
            {status === "idle" && (
              <div className="reveal__intro">
                <span className="reveal__intro-icon">
                  <Sparkles size={26} aria-hidden="true" />
                </span>
                <h4>Revele os detalhes</h4>
                <p>
                  A IA transforma o recorte em uma análise completa: identificação,
                  características, funcionamento, história e incertezas.
                </p>
                <button
                  type="button"
                  className="btn btn--primary btn--block"
                  onClick={onAnalyze}
                >
                  <Sparkles size={16} aria-hidden="true" />
                  Analisar com IA
                </button>
              </div>
            )}

            {status === "loading" && (
              <div className="reveal__loading" role="status" aria-live="polite">
                <span className="spinner spinner--lg" aria-hidden="true" />
                <h4>Analisando o objeto</h4>
                <p>
                  Identificando forma, materiais e contexto visual. A análise de preços
                  e o chat ficam disponíveis depois desta etapa.
                </p>
                <button
                  type="button"
                  className="btn btn--ghost btn--sm"
                  onClick={onCancel}
                >
                  Cancelar
                </button>
              </div>
            )}

            {status === "error" && (
              <div className="reveal__error">
                <span className="reveal__error-icon">
                  <CircleAlert size={22} aria-hidden="true" />
                </span>
                <h4>Não foi possível concluir a análise</h4>
                <p>{data.state.message}</p>
                <button
                  type="button"
                  className="btn btn--secondary btn--sm"
                  onClick={onAnalyze}
                >
                  Tentar novamente
                </button>
              </div>
            )}

            {status === "success" && success && (
              <div className="reveal__result">
                {data.analysis ? (
                  <ResultTabs
                    kind={data.kind}
                    analysis={data.analysis}
                    title={data.title}
                    category={data.category}
                    score={data.score}
                    uncertain={data.uncertain}
                    meta={data.meta}
                    analysisId={data.analysisId ?? null}
                    cloudAvailable={Boolean(data.cloudAvailable)}
                    onOpenAuth={onOpenAuth}
                    notify={notify}
                  />
                ) : (
                  <div className="reveal__sections">
                    {data.sections.map((section, index) => (
                      <div className="reveal-section" key={`${section.label}-${index}`}>
                        <span className="reveal-section__index">
                          {String(index + 1).padStart(2, "0")}
                        </span>
                        <div>
                          <h4>{section.label}</h4>
                          <p>{section.text}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {status === "success" && (
              <footer className="reveal__actions">
                <button
                  type="button"
                  className="btn btn--secondary btn--sm"
                  onClick={handleCopy}
                  disabled={!data.analysisText}
                >
                  <Copy size={14} aria-hidden="true" />
                  Copiar
                </button>
                <button
                  type="button"
                  className="btn btn--secondary btn--sm"
                  onClick={onDownload}
                >
                  <Download size={14} aria-hidden="true" />
                  Baixar imagem
                </button>
                <button
                  type="button"
                  className="btn btn--ghost btn--sm"
                  onClick={onClose}
                >
                  <Check size={14} aria-hidden="true" />
                  Concluir
                </button>
              </footer>
            )}
          </aside>
        </div>
      </section>
    </div>
  );
}
