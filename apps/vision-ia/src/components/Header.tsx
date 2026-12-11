import { ArrowLeft, History, LogIn, Settings2, UserRound } from "lucide-react";
import type { AuthStatus, AuthUser } from "../hooks/useAuth";
import type { AiHealthState } from "../types";
import "./Header.css";

interface HeaderProps {
  screen: "welcome" | "studio";
  health: AiHealthState;
  historyCount: number;
  authStatus: AuthStatus;
  user: AuthUser | null;
  onHome: () => void;
  onOpenHistory: () => void;
  onOpenSettings: () => void;
  onOpenAuth: () => void;
}

function healthPresentation(health: AiHealthState): {
  label: string;
  shortLabel: string;
  className: string;
  dotClass: string;
  title: string;
} {
  switch (health.status) {
    case "configured":
      return {
        label: "IA conectada",
        shortLabel: "IA",
        className: "ai-pill--ready",
        dotClass: "status-dot--live",
        title: `Análise com IA disponível · ${health.model ?? "OpenAI"}`,
      };
    case "not_configured":
      return {
        label: "IA não configurada",
        shortLabel: "IA",
        className: "ai-pill--warning",
        dotClass: "status-dot--warning",
        title: "Adicione OPENAI_API_KEY no arquivo .env do servidor para ativar a análise com IA.",
      };
    case "offline":
      return {
        label: "Servidor offline",
        shortLabel: "off",
        className: "ai-pill--offline",
        dotClass: "status-dot--danger",
        title: health.message,
      };
    default:
      return {
        label: "Verificando IA",
        shortLabel: "···",
        className: "ai-pill--checking",
        dotClass: "status-dot--cyan",
        title: "Verificando conexão com o servidor de IA…",
      };
  }
}

export function Header({
  screen,
  health,
  historyCount,
  authStatus,
  user,
  onHome,
  onOpenHistory,
  onOpenSettings,
  onOpenAuth,
}: HeaderProps) {
  const status = healthPresentation(health);
  const isStudio = screen === "studio";

  return (
    <header className="app-header">
      <div className="header-inner">
        <button
          type="button"
          className="brand"
          onClick={onHome}
          aria-label={isStudio ? "Encerrar câmera e voltar ao início" : "Visual AI — início"}
        >
          {isStudio && (
            <span className="brand__back" aria-hidden="true">
              <ArrowLeft size={15} />
            </span>
          )}
          <span className="brand__mark" aria-hidden="true">
            <svg viewBox="0 0 40 40" fill="none">
              <path
                d="M12 5H7a2 2 0 0 0-2 2v5M28 5h5a2 2 0 0 1 2 2v5M12 35H7a2 2 0 0 1-2-2v-5M28 35h5a2 2 0 0 0 2-2v-5"
                stroke="currentColor"
                strokeWidth="2.4"
                strokeLinecap="round"
              />
              <ellipse cx="20" cy="20" rx="8.5" ry="5.6" stroke="currentColor" strokeWidth="2" />
              <circle cx="20" cy="20" r="2.4" fill="currentColor" />
            </svg>
          </span>
          <span className="brand__copy">
            <span className="brand__name">Visual AI</span>
            <span className="brand__tagline">VISION ENGINE</span>
          </span>
        </button>

        <div className="header-spacer" />

        <div
          className={`ai-pill ${status.className}`}
          title={status.title}
          aria-label={status.label}
        >
          <span className={`status-dot ${status.dotClass}`} aria-hidden="true" />
          <span className="ai-pill__label">{status.label}</span>
          <span className="ai-pill__short">{status.shortLabel}</span>
          {health.status === "configured" && health.model && (
            <span className="ai-pill__model">{health.model.toUpperCase()}</span>
          )}
        </div>

        <div className="header-actions">
          <button
            type="button"
            className={`header-btn header-account ${
              authStatus === "signed_in" ? "header-account--active" : ""
            }`}
            onClick={onOpenAuth}
            aria-label={
              user ? `Conta de ${user.displayName}` : "Entrar na conta"
            }
            title={user ? `Conta: ${user.email}` : "Entrar para sincronizar"}
          >
            {user ? <UserRound size={18} aria-hidden="true" /> : <LogIn size={18} aria-hidden="true" />}
            <span className="header-btn__label">
              {user
                ? user.displayName.split(" ")[0]
                : authStatus === "disabled"
                  ? "Conta"
                  : "Entrar"}
            </span>
          </button>
          <button
            type="button"
            className="header-btn"
            onClick={onOpenHistory}
            aria-label={`Abrir histórico (${historyCount} ${historyCount === 1 ? "análise" : "análises"})`}
            title="Histórico de análises"
          >
            <History size={18} aria-hidden="true" />
            <span className="header-btn__label">Histórico</span>
            {historyCount > 0 && (
              <span className="header-btn__badge" aria-hidden="true">
                {historyCount > 99 ? "99+" : historyCount}
              </span>
            )}
          </button>
          <button
            type="button"
            className="header-btn header-btn--icon"
            onClick={onOpenSettings}
            aria-label="Configurações"
            title="Configurações"
          >
            <Settings2 size={18} aria-hidden="true" />
          </button>
        </div>
      </div>
    </header>
  );
}
