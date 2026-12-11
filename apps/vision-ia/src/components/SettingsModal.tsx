import {
  CircleAlert,
  Cpu,
  KeyRound,
  RefreshCw,
  RotateCcw,
  Settings2,
  ShieldCheck,
} from "lucide-react";
import { useState } from "react";
import {
  CONFIDENCE_THRESHOLD_MAX,
  CONFIDENCE_THRESHOLD_MIN,
} from "../data/cocoLabels";
import type { AiHealthState, Settings } from "../types";
import { Modal } from "./Modal";
import "./SettingsModal.css";

interface SettingsModalProps {
  settings: Settings;
  onChange: (patch: Partial<Settings>) => void;
  onReset: () => void;
  health: AiHealthState;
  onRefreshHealth: () => Promise<AiHealthState>;
  onClose: () => void;
}

function Toggle({
  checked,
  onChange,
  label,
  description,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  description: string;
}) {
  return (
    <label className="settings-toggle">
      <span className="settings-toggle__copy">
        <strong>{label}</strong>
        <small>{description}</small>
      </span>
      <span className={`switch ${checked ? "is-on" : ""}`}>
        <input
          type="checkbox"
          checked={checked}
          onChange={(event) => onChange(event.target.checked)}
        />
        <span className="switch__track" aria-hidden="true">
          <span className="switch__thumb" />
        </span>
      </span>
    </label>
  );
}

function HealthCard({ health }: { health: AiHealthState }) {
  if (health.status === "checking") {
    return (
      <div className="settings-health settings-health--checking">
        <span className="spinner" aria-hidden="true" />
        <div>
          <strong>Verificando servidor…</strong>
          <p>Conectando ao backend de análise.</p>
        </div>
      </div>
    );
  }

  if (health.status === "configured") {
    return (
      <div className="settings-health settings-health--ready">
        <span className="status-dot status-dot--live" aria-hidden="true" />
        <div>
          <strong>IA conectada</strong>
          <p>
            Provedor de IA conectado · modelo{" "}
            <code className="code-inline">{health.model}</code>
          </p>
        </div>
      </div>
    );
  }

  if (health.status === "offline") {
    return (
      <div className="settings-health settings-health--danger">
        <CircleAlert size={16} aria-hidden="true" />
        <div>
          <strong>Servidor offline</strong>
          <p>{health.message}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="settings-health settings-health--warning">
      <KeyRound size={16} aria-hidden="true" />
      <div>
        <strong>Chave de IA não configurada</strong>
        <p>
          A detecção local funciona normalmente. Para as descrições com IA,
          configure o servidor:
        </p>
        <ol className="settings-steps">
          <li>
            Crie ou edite o arquivo <code className="code-inline">.env</code> na raiz
            do projeto.
          </li>
          <li>
            Defina <code className="code-inline">OPENAI_API_KEY</code> e, se usar outro
            provedor compatível, <code className="code-inline">OPENAI_BASE_URL</code> e{" "}
            <code className="code-inline">OPENAI_MODEL</code>.
          </li>
          <li>
            Reinicie com <code className="code-inline">npm run dev</code>.
          </li>
        </ol>
        <p className="settings-health__note">
          A chave fica somente no servidor e nunca é enviada ao navegador.
        </p>
      </div>
    </div>
  );
}

export function SettingsModal({
  settings,
  onChange,
  onReset,
  health,
  onRefreshHealth,
  onClose,
}: SettingsModalProps) {
  const [refreshing, setRefreshing] = useState(false);
  const thresholdPercent = Math.round(settings.confidenceThreshold * 100);

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await onRefreshHealth();
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <Modal onClose={onClose} labelledBy="settings-title" className="settings-modal">
      <div className="settings-heading">
        <span className="settings-heading__icon">
          <Settings2 size={19} aria-hidden="true" />
        </span>
        <div>
          <p className="modal-card__eyebrow">Preferências</p>
          <h2 id="settings-title">Configurações</h2>
        </div>
      </div>
      <p className="modal-card__lead">
        Ajuste o comportamento da detecção local e da análise com inteligência
        artificial.
      </p>

      <section className="settings-section">
        <div className="settings-section__head">
          <span className="settings-section__icon">
            <Cpu size={15} aria-hidden="true" />
          </span>
          <div>
            <h3>Detecção local</h3>
            <p>Processamento no navegador com MediaPipe.</p>
          </div>
        </div>

        <div className="settings-range">
          <div className="settings-range__head">
            <label htmlFor="confidence-threshold">Confiança mínima</label>
            <output htmlFor="confidence-threshold">{thresholdPercent}%</output>
          </div>
                    <input
            id="confidence-threshold"
            type="range"
            min={Math.round(CONFIDENCE_THRESHOLD_MIN * 100)}
            max={Math.round(CONFIDENCE_THRESHOLD_MAX * 100)}
            step={1}
            value={thresholdPercent}
            onChange={(event) =>
              onChange({ confidenceThreshold: Number(event.target.value) / 100 })
            }
          />
          <div className="settings-range__scale" aria-hidden="true">
            <span>Mais objetos</span>
            <span>Mais rigor</span>
          </div>
          {thresholdPercent < 30 && (
            <p className="settings-range__warning">
              Valores baixos aumentam o número de detecções, mas também o risco de
              falsos positivos.
            </p>
          )}
          {thresholdPercent >= Math.round(CONFIDENCE_THRESHOLD_MAX * 100) - 2 && (
            <p className="settings-range__warning">
              No máximo, objetos menores ou menos nítidos podem não aparecer. Se isso acontecer,
              reduza um pouco o controle.
            </p>
          )}
        </div>

        <Toggle
          checked={settings.showBoxes}
          onChange={(showBoxes) => onChange({ showBoxes })}
          label="Mostrar caixas de detecção"
          description="Exibe os contornos e rótulos sobre a imagem."
        />
        <Toggle
          checked={settings.autoAnalyze}
          onChange={(autoAnalyze) => onChange({ autoAnalyze })}
          label="Analisar objeto automaticamente"
          description="Ao tocar em um objeto, envia o recorte para a IA."
        />
        <Toggle
          checked={settings.saveHistory}
          onChange={(saveHistory) => onChange({ saveHistory })}
          label="Salvar análises no histórico"
          description="Mantém resumos e imagens apenas neste navegador."
        />
      </section>

      <section className="settings-section">
        <div className="settings-section__head">
          <span className="settings-section__icon settings-section__icon--violet">
            <ShieldCheck size={15} aria-hidden="true" />
          </span>
          <div>
            <h3>Inteligência artificial</h3>
            <p>Conexão segura pelo backend do projeto.</p>
          </div>
          <button
            type="button"
            className="settings-refresh"
            onClick={() => void handleRefresh()}
            disabled={refreshing}
          >
            <RefreshCw
              size={13}
              className={refreshing ? "spin-icon" : ""}
              aria-hidden="true"
            />
            Verificar
          </button>
        </div>
        <HealthCard health={health} />
      </section>

      <section className="settings-section settings-section--compact">
        <div className="settings-note">
          <ShieldCheck size={15} aria-hidden="true" />
          <p>
            O vídeo da câmera é processado localmente. Somente a imagem escolhida
            para análise é enviada ao servidor, que conversa com o provedor de IA.
            O histórico fica no IndexedDB e pode ser apagado a qualquer momento.
          </p>
        </div>
      </section>

      <div className="settings-footer">
        <button type="button" className="btn btn--ghost btn--sm" onClick={onReset}>
          <RotateCcw size={13} aria-hidden="true" />
          Restaurar padrões
        </button>
        <button type="button" className="btn btn--primary btn--sm" onClick={onClose}>
          Concluir
        </button>
      </div>
    </Modal>
  );
}
