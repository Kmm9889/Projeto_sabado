import { createPortal } from "react-dom";
import { CircleCheck, CircleX, Info, X } from "lucide-react";
import type { ToastMessage } from "../types";
import "./Toast.css";

interface ToastViewportProps {
  toasts: ToastMessage[];
  onDismiss: (id: number) => void;
}

const icons = {
  success: CircleCheck,
  error: CircleX,
  info: Info,
};

export function ToastViewport({ toasts, onDismiss }: ToastViewportProps) {
  if (toasts.length === 0) return null;

  return createPortal(
    <div className="toast-viewport" aria-live="polite" aria-atomic="false">
      {toasts.map((toast) => {
        const Icon = icons[toast.type];
        return (
          <div
            key={toast.id}
            className={`toast toast--${toast.type}`}
            role={toast.type === "error" ? "alert" : "status"}
          >
            <span className="toast__icon" aria-hidden="true">
              <Icon size={17} />
            </span>
            <div className="toast__content">
              <p className="toast__title">{toast.title}</p>
              {toast.description && (
                <p className="toast__description">{toast.description}</p>
              )}
            </div>
            <button
              type="button"
              className="toast__close"
              onClick={() => onDismiss(toast.id)}
              aria-label="Fechar notificação"
            >
              <X size={14} aria-hidden="true" />
            </button>
          </div>
        );
      })}
    </div>,
    document.body,
  );
}
