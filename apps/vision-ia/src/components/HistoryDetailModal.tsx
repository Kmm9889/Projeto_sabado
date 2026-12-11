import { Copy, Download, ImageOff } from "lucide-react";
import type { HistoryRecord } from "../types";
import {
  copyTextToClipboard,
  formatDateTime,
  formatScore,
  objectAnalysisToText,
  sceneAnalysisToText,
} from "../utils/format";
import { downloadDataUrl, timestampedFilename } from "../services/imageService";
import { ResultTabs } from "./ResultTabs";
import { Modal } from "./Modal";
import "./HistoryDetail.css";

interface HistoryDetailModalProps {
  record: HistoryRecord;
  cloudAvailable: boolean;
  onOpenAuth: () => void;
  onClose: () => void;
  notify: (
    type: "success" | "error" | "info",
    title: string,
    description?: string,
  ) => void;
}

export function HistoryDetailModal({
  record,
  cloudAvailable,
  onOpenAuth,
  onClose,
  notify,
}: HistoryDetailModalProps) {
  const handleCopy = async () => {
    try {
      const text =
        record.kind === "object"
          ? objectAnalysisToText(record.analysis)
          : sceneAnalysisToText(record.analysis);
      await copyTextToClipboard(text);
      notify("success", "Análise copiada", "O conteúdo está na área de transferência.");
    } catch (error) {
      notify(
        "error",
        "Não foi possível copiar",
        error instanceof Error ? error.message : undefined,
      );
    }
  };

  const handleDownload = async () => {
    if (!record.image) return;

    if (record.image.startsWith("data:")) {
      downloadDataUrl(record.image, timestampedFilename("visual-ai-historico"));
      notify("success", "Imagem baixada", "O registro foi salvo em imagem.");
      return;
    }

    try {
      const response = await fetch(record.image);
      if (!response.ok) throw new Error("A imagem não está mais disponível.");
      const blob = await response.blob();
      const objectUrl = URL.createObjectURL(blob);
      downloadDataUrl(objectUrl, timestampedFilename("visual-ai-historico"));
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 4000);
      notify("success", "Imagem baixada", "O registro foi salvo em imagem.");
    } catch (error) {
      notify(
        "error",
        "Não foi possível baixar",
        error instanceof Error ? error.message : undefined,
      );
    }
  };

  const uncertain =
    record.kind === "object" ? !record.analysis.objetoIdentificado : false;

  return (
    <Modal
      onClose={onClose}
      labelledBy="history-detail-title"
      className="history-detail-modal"
    >
      {record.image ? (
        <div className="history-detail-media">
          <img src={record.image} alt={`Registro: ${record.title}`} />
          <div className="history-detail-media__overlay">
            <span className="pill pill--cyan">
              {record.kind === "object" ? "Objeto" : "Cena"}
            </span>
            {record.confidence !== null && (
              <span className="pill">{formatScore(record.confidence)}</span>
            )}
            {record.remote && <span className="pill">Nuvem</span>}
          </div>
        </div>
      ) : (
        <div className="history-detail-media history-detail-media--empty">
          <ImageOff size={26} aria-hidden="true" />
          <span>Imagem não disponível</span>
        </div>
      )}

      <div className="history-detail-head">
        <p className="modal-card__eyebrow">Análise salva</p>
        <h2 id="history-detail-title">{record.title}</h2>
        <div className="history-detail-meta">
          <span className="pill pill--violet">{record.category || "Sem categoria"}</span>
          <span>{formatDateTime(record.createdAt)}</span>
          <span className="history-detail-meta__divider" aria-hidden="true" />
          <span>{record.model || "modelo não informado"}</span>
        </div>
      </div>

      <div className="history-detail-body history-detail-body--tabs">
        <ResultTabs
          kind={record.kind}
          analysis={record.analysis}
          title={record.title}
          category={record.category}
          score={record.confidence ?? undefined}
          uncertain={uncertain}
          meta={record.model}
          analysisId={record.remote ? record.id : null}
          cloudAvailable={cloudAvailable}
          onOpenAuth={onOpenAuth}
          notify={notify}
        />
      </div>

      <div className="history-detail-actions">
        <button type="button" className="btn btn--secondary btn--sm" onClick={() => void handleCopy()}>
          <Copy size={14} aria-hidden="true" />
          Copiar análise
        </button>
        {record.image && (
          <button
            type="button"
            className="btn btn--ghost btn--sm"
            onClick={() => void handleDownload()}
          >
            <Download size={14} aria-hidden="true" />
            Baixar imagem
          </button>
        )}
      </div>
    </Modal>
  );
}
