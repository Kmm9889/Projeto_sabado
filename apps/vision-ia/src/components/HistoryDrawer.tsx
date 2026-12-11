import {
  Check,
  History,
  ImageOff,
  RefreshCw,
  Trash2,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { HistoryRecord } from "../types";
import { formatDateTime, formatScore, truncate } from "../utils/format";
import "./HistoryDrawer.css";

interface HistoryDrawerProps {
  open: boolean;
  records: HistoryRecord[];
  loading: boolean;
  error: string | null;
  supported: boolean;
  onClose: () => void;
  onOpenRecord: (record: HistoryRecord) => void;
  onRemove: (id: string) => Promise<void>;
  onClearAll: () => Promise<void>;
  onRefresh: () => Promise<void>;
  notify: (
    type: "success" | "error" | "info",
    title: string,
    description?: string,
  ) => void;
}

export function HistoryDrawer({
  open,
  records,
  loading,
  error,
  supported,
  onClose,
  onOpenRecord,
  onRemove,
  onClearAll,
  onRefresh,
  notify,
}: HistoryDrawerProps) {
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [clearing, setClearing] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    setPendingDeleteId(null);
    setConfirmClear(false);

    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
      }
    };
    document.addEventListener("keydown", handleKey);

    const timer = window.setTimeout(() => panelRef.current?.focus(), 30);

    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("keydown", handleKey);
      document.body.style.overflow = previousOverflow;
    };
  }, [onClose, open]);

  if (!open) return null;

  const handleDelete = async (record: HistoryRecord) => {
    setBusyId(record.id);
    try {
      await onRemove(record.id);
      setPendingDeleteId(null);
      notify("success", "Registro excluído", `“${truncate(record.title, 48)}” foi removido.`);
    } catch (deleteError) {
      notify(
        "error",
        "Não foi possível excluir",
        deleteError instanceof Error ? deleteError.message : undefined,
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleClear = async () => {
    setClearing(true);
    try {
      await onClearAll();
      setConfirmClear(false);
      notify("success", "Histórico limpo", "Todas as análises foram removidas deste dispositivo.");
    } catch (clearError) {
      notify(
        "error",
        "Não foi possível limpar",
        clearError instanceof Error ? clearError.message : undefined,
      );
    } finally {
      setClearing(false);
    }
  };

  return createPortal(
    <div
      className="history-layer"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={panelRef}
        className="history-drawer"
        role="dialog"
        aria-modal="true"
        aria-labelledby="history-title"
        tabIndex={-1}
      >
        <header className="history-head">
          <div>
            <p className="history-head__eyebrow">Arquivo local</p>
            <h2 id="history-title">Histórico</h2>
            <p className="history-head__count">
              {records.length} {records.length === 1 ? "análise salva" : "análises salvas"}
              {records.length > 0 && " · neste dispositivo"}
            </p>
          </div>
          <div className="history-head__actions">
            <button
              type="button"
              className="icon-btn"
              onClick={() => void onRefresh()}
              disabled={loading}
              aria-label="Atualizar histórico"
              title="Atualizar"
            >
              <RefreshCw size={16} className={loading ? "spin-icon" : ""} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="icon-btn"
              onClick={onClose}
              aria-label="Fechar histórico"
            >
              <X size={17} aria-hidden="true" />
            </button>
          </div>
        </header>

        <div className="history-body">
          {!supported && (
            <div className="callout callout--warning">
              <ImageOff size={16} aria-hidden="true" />
              <span>
                Este navegador não oferece armazenamento local (IndexedDB). O
                histórico não estará disponível.
              </span>
            </div>
          )}

          {error && (
            <div className="callout callout--danger">
              <ImageOff size={16} aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          {loading && records.length === 0 && (
            <div className="history-loading">
              <span className="spinner" aria-hidden="true" />
              Carregando análises…
            </div>
          )}

          {!loading && supported && records.length === 0 && (
            <div className="history-empty">
              <span className="history-empty__icon">
                <History size={25} aria-hidden="true" />
              </span>
              <h3>Nenhuma análise ainda</h3>
              <p>
                Quando você analisar um objeto ou uma cena, o resumo aparecerá aqui
                — salvo apenas no seu navegador.
              </p>
            </div>
          )}

          {records.length > 0 && (
            <ul className="history-list">
              {records.map((record) => {
                const confirming = pendingDeleteId === record.id;
                const busy = busyId === record.id;

                return (
                  <li key={record.id} className="history-card">
                    <button
                      type="button"
                      className="history-card__main"
                      onClick={() => onOpenRecord(record)}
                    >
                      <span className="history-card__thumb">
                        {record.image ? (
                          <img src={record.image} alt="" />
                        ) : (
                          <ImageOff size={18} aria-hidden="true" />
                        )}
                        <span className="history-card__kind">
                          {record.kind === "object" ? "Objeto" : "Cena"}
                        </span>
                      </span>
                      <span className="history-card__content">
                        <span className="history-card__row">
                          <strong>{record.title}</strong>
                          {record.confidence !== null && (
                            <span className="history-card__confidence">
                              {formatScore(record.confidence)}
                            </span>
                          )}
                        </span>
                        <span className="history-card__meta">
                          {record.category} · {formatDateTime(record.createdAt)}
                        </span>
                        <span className="history-card__summary">{record.summary}</span>
                      </span>
                    </button>

                    <div className="history-card__actions">
                      {confirming ? (
                        <>
                          <button
                            type="button"
                            className="history-card__confirm"
                            onClick={() => void handleDelete(record)}
                            disabled={busy}
                            aria-label="Confirmar exclusão"
                            title="Confirmar exclusão"
                          >
                            {busy ? (
                              <span className="spinner" aria-hidden="true" />
                            ) : (
                              <Check size={14} aria-hidden="true" />
                            )}
                          </button>
                          <button
                            type="button"
                            className="history-card__cancel"
                            onClick={() => setPendingDeleteId(null)}
                            aria-label="Cancelar exclusão"
                            title="Cancelar"
                          >
                            <X size={14} aria-hidden="true" />
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          className="history-card__delete"
                          onClick={() => setPendingDeleteId(record.id)}
                          aria-label={`Excluir ${record.title}`}
                          title="Excluir"
                        >
                          <Trash2 size={14} aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <footer className="history-foot">
          {confirmClear ? (
            <div className="history-clear-confirm">
              <p>
                Apagar as <strong>{records.length}</strong> análises salvas? Esta ação
                não pode ser desfeita.
              </p>
              <div className="history-clear-confirm__actions">
                <button
                  type="button"
                  className="btn btn--ghost btn--sm"
                  onClick={() => setConfirmClear(false)}
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  className="btn btn--danger btn--sm"
                  onClick={() => void handleClear()}
                  disabled={clearing}
                >
                  {clearing ? <span className="spinner" aria-hidden="true" /> : null}
                  Limpar definitivamente
                </button>
              </div>
            </div>
          ) : (
            <>
              <span className="history-foot__note">
                Armazenamento privado no navegador · até 40 análises
              </span>
              <button
                type="button"
                className="history-foot__clear"
                onClick={() => setConfirmClear(true)}
                disabled={records.length === 0}
              >
                <Trash2 size={13} aria-hidden="true" />
                Limpar tudo
              </button>
            </>
          )}
        </footer>
      </div>
    </div>,
    document.body,
  );
}

