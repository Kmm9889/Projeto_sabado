import {
  Camera,
  ImagePlus,
  KeyRound,
  Lock,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { Modal } from "./Modal";
import "./PermissionModal.css";

interface PermissionModalProps {
  onAllow: () => void;
  onUpload: () => void;
  onClose: () => void;
}

export function PermissionModal({ onAllow, onUpload, onClose }: PermissionModalProps) {
  return (
    <Modal onClose={onClose} labelledBy="camera-permission-title" className="permission-modal">
      <div className="permission-hero" aria-hidden="true">
        <span className="permission-hero__orbit permission-hero__orbit--outer" />
        <span className="permission-hero__orbit permission-hero__orbit--inner" />
        <span className="permission-hero__icon">
          <Camera size={27} />
        </span>
        <span className="permission-hero__spark permission-hero__spark--one" />
        <span className="permission-hero__spark permission-hero__spark--two" />
      </div>

      <p className="modal-card__eyebrow">Permissão de câmera</p>
      <h2 id="camera-permission-title">Vamos ativar sua visão?</h2>
      <p className="modal-card__lead">
        O Visual AI precisa acessar sua câmera para identificar objetos em tempo
        real. A detecção acontece no seu dispositivo — você mantém o controle.
      </p>

      <ul className="permission-list">
        <li>
          <span className="permission-list__icon">
            <ShieldCheck size={17} aria-hidden="true" />
          </span>
          <div>
            <strong>Processamento local</strong>
            <p>Os quadros do vídeo são analisados no seu navegador e não são enviados continuamente.</p>
          </div>
        </li>
        <li>
          <span className="permission-list__icon">
            <Sparkles size={17} aria-hidden="true" />
          </span>
          <div>
            <strong>IA sob demanda</strong>
            <p>Somente a imagem que você escolher analisar é enviada ao servidor de IA.</p>
          </div>
        </li>
        <li>
          <span className="permission-list__icon">
            <Lock size={17} aria-hidden="true" />
          </span>
          <div>
            <strong>Você no controle</strong>
            <p>Encerre a câmera a qualquer momento e apague seu histórico quando quiser.</p>
          </div>
        </li>
      </ul>

      <div className="permission-actions">
        <button type="button" className="btn btn--primary btn--lg btn--block" onClick={onAllow}>
          <Camera size={18} aria-hidden="true" />
          Permitir acesso à câmera
        </button>
        <button type="button" className="btn btn--secondary btn--block" onClick={onUpload}>
          <ImagePlus size={17} aria-hidden="true" />
          Usar uma imagem da galeria
        </button>
      </div>

      <p className="permission-footnote">
        <KeyRound size={13} aria-hidden="true" />
        A câmera funciona apenas em HTTPS ou localhost. Você pode negar a permissão
        e continuar usando o reconhecimento por imagens.
      </p>
    </Modal>
  );
}
