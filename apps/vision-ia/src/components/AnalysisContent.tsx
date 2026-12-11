import { CircleAlert, Sparkles } from "lucide-react";
import type { ObjectAnalysis, SceneAnalysis } from "../types";
import { confidenceLabel, formatScore } from "../utils/format";
import "./AnalysisContent.css";

interface ListSectionProps {
  title: string;
  items: string[];
  variant?: "chips" | "bullets";
  note?: string;
}

function ListSection({ title, items, variant = "bullets", note }: ListSectionProps) {
  if (items.length === 0) return null;

  return (
    <section className="analysis-section">
      <h3 className="analysis-section__title">{title}</h3>
      {note && <p className="analysis-section__note">{note}</p>}
      {variant === "chips" ? (
        <ul className="analysis-chips">
          {items.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      ) : (
        <ul className="analysis-bullets">
          {items.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      )}
    </section>
  );
}

function TextSection({ title, text }: { title: string; text: string }) {
  if (!text) return null;
  return (
    <section className="analysis-section">
      <h3 className="analysis-section__title">{title}</h3>
      <p className="analysis-text">{text}</p>
    </section>
  );
}

export function ObjectAnalysisContent({ analysis }: { analysis: ObjectAnalysis }) {
  const identified = analysis.objetoIdentificado;

  return (
    <div className="analysis-content">
      {!identified && (
        <div className="callout callout--warning analysis-content__alert">
          <CircleAlert size={16} aria-hidden="true" />
          <span>
            A imagem não permitiu uma identificação segura. As informações abaixo
            são observações limitadas ao que está visível.
          </span>
        </div>
      )}

      <div className="analysis-overview">
        <span className="analysis-overview__eyebrow">Visão geral</span>
        <p className="analysis-text analysis-text--lead">{analysis.descricao}</p>
      </div>

      <div className="analysis-grid">
        <TextSection title="Para que serve" text={analysis.funcao} />
        <TextSection title="Como funciona" text={analysis.comoFunciona} />
      </div>

      <ListSection title="Características" items={analysis.caracteristicas} variant="chips" />
      <ListSection title="Materiais" items={analysis.materiais} variant="chips" />
      <ListSection
        title="Possíveis marcas e modelos"
        items={analysis.marcasModelos}
        variant="chips"
        note="Listado apenas quando há evidência visual clara."
      />
      <ListSection title="Componentes" items={analysis.componentes} variant="chips" />
      <ListSection title="Aplicações" items={analysis.aplicacoes} />
      <ListSection title="Curiosidades" items={analysis.curiosidades} />

      <TextSection title="Contexto histórico" text={analysis.historia} />

      {analysis.avisoIncerteza && (
        <div className="callout callout--info analysis-content__note">
          <Sparkles size={15} aria-hidden="true" />
          <span>{analysis.avisoIncerteza}</span>
        </div>
      )}

      <p className="analysis-disclaimer">
        Conteúdo gerado por inteligência artificial a partir da imagem. Confirme
        informações importantes em fontes confiáveis.
      </p>
    </div>
  );
}

function confidenceClass(confidence: SceneAnalysis["objetos"][number]["confianca"]): string {
  return `confidence-badge confidence-badge--${confidence}`;
}

export function SceneAnalysisContent({ analysis }: { analysis: SceneAnalysis }) {
  return (
    <div className="analysis-content">
      {!analysis.objetoIdentificado && (
        <div className="callout callout--warning analysis-content__alert">
          <CircleAlert size={16} aria-hidden="true" />
          <span>
            A cena não pôde ser identificada com segurança. Veja abaixo o que ainda
            é possível observar.
          </span>
        </div>
      )}

      <div className="analysis-overview">
        <span className="analysis-overview__eyebrow">Resumo da cena</span>
        <p className="analysis-text analysis-text--lead">{analysis.resumo}</p>
      </div>

      {analysis.objetos.length > 0 && (
        <section className="analysis-section">
          <h3 className="analysis-section__title">
            Objetos em destaque
            <span className="analysis-section__count">{analysis.objetos.length}</span>
          </h3>
          <ul className="scene-objects">
            {analysis.objetos.map((object) => (
              <li key={`${object.nome}-${object.categoria}`} className="scene-object">
                <div className="scene-object__head">
                  <strong>{object.nome}</strong>
                  <span className={confidenceClass(object.confianca)}>
                    {confidenceLabel(object.confianca)}
                  </span>
                </div>
                <span className="scene-object__category">{object.categoria}</span>
                {object.descricao && (
                  <p className="scene-object__description">{object.descricao}</p>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      <TextSection title="Contexto" text={analysis.contexto} />
      <ListSection title="Curiosidades" items={analysis.curiosidades} />

      {analysis.avisoIncerteza && (
        <div className="callout callout--info analysis-content__note">
          <Sparkles size={15} aria-hidden="true" />
          <span>{analysis.avisoIncerteza}</span>
        </div>
      )}

      <p className="analysis-disclaimer">
        Conteúdo gerado por inteligência artificial a partir da imagem. Confirme
        informações importantes em fontes confiáveis.
      </p>
    </div>
  );
}

export function AnalysisSkeleton({ label }: { label?: string }) {
  return (
    <div className="analysis-loading" role="status" aria-live="polite">
      <div className="analysis-loading__orb" aria-hidden="true">
        <Sparkles size={20} />
        <span className="analysis-loading__ring" />
      </div>
      <p className="analysis-loading__title">{label ?? "Analisando com IA…"}</p>
      <p className="analysis-loading__hint">
        Lendo a imagem e organizando descrição, função e contexto.
      </p>
      <div className="analysis-loading__bars" aria-hidden="true">
        <span style={{ width: "92%" }} />
        <span style={{ width: "76%" }} />
        <span style={{ width: "84%" }} />
        <span style={{ width: "58%" }} />
      </div>
    </div>
  );
}

export function AnalysisMeta({
  model,
  elapsedMs,
  confidence,
}: {
  model: string;
  elapsedMs: number;
  confidence?: string;
}) {
  return (
    <div className="analysis-meta">
      <span>{model}</span>
      <span className="analysis-meta__divider" aria-hidden="true" />
      <span>{elapsedMs < 1000 ? `${elapsedMs} ms` : `${(elapsedMs / 1000).toFixed(1)} s`}</span>
      {confidence && (
        <>
          <span className="analysis-meta__divider" aria-hidden="true" />
          <span>Confiança {confidence}</span>
        </>
      )}
    </div>
  );
}

export function ScoreBar({ score }: { score: number }) {
  return (
    <span className="score-bar" aria-hidden="true">
      <span style={{ width: `${Math.round(Math.max(0, Math.min(1, score)) * 100)}%` }} />
    </span>
  );
}

export function scoreLabel(score: number): string {
  return formatScore(score);
}
