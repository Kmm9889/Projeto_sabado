import {
  Cloud,
  KeyRound,
  Loader2,
  LogIn,
  LogOut,
  Mail,
  ShieldCheck,
  UserPlus,
} from "lucide-react";
import { useState } from "react";
import type { AuthUser, AuthStatus } from "../hooks/useAuth";
import { Modal } from "./Modal";
import "./AuthModal.css";

interface AuthModalProps {
  status: AuthStatus;
  configured: boolean;
  user: AuthUser | null;
  error: string | null;
  onClearError: () => void;
  onSignIn: (email: string, password: string) => Promise<void>;
  onSignUp: (
    email: string,
    password: string,
    displayName: string,
  ) => Promise<{ needsConfirmation: boolean }>;
  onSignOut: () => Promise<void>;
  onResetPassword: (email: string) => Promise<void>;
  onClose: () => void;
}

type Mode = "signin" | "signup" | "reset";

export function AuthModal({
  status,
  configured,
  user,
  error,
  onClearError,
  onSignIn,
  onSignUp,
  onSignOut,
  onResetPassword,
  onClose,
}: AuthModalProps) {
  const [mode, setMode] = useState<Mode>("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);

  const signedIn = status === "signed_in" && user;

  const switchMode = (next: Mode) => {
    setMode(next);
    setNotice(null);
    setLocalError(null);
    onClearError();
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setLocalError(null);
    setNotice(null);
    setBusy(true);

    try {
      if (mode === "signin") {
        await onSignIn(email, password);
        onClose();
      } else if (mode === "signup") {
        const result = await onSignUp(email, password, displayName);
        if (result.needsConfirmation) {
          switchMode("signin");
          setNotice(
            "Conta criada. Confirme o e-mail enviado pelo Supabase para ativar o acesso.",
          );
        } else {
          onClose();
        }
      } else {
        await onResetPassword(email);
        setNotice("Se este e-mail estiver cadastrado, enviamos um link de recuperação.");
      }
    } catch (submitError) {
      setLocalError(
        submitError instanceof Error
          ? submitError.message
          : "Não foi possível concluir a operação.",
      );
    } finally {
      setBusy(false);
    }
  };

  if (!configured) {
    return (
      <Modal onClose={onClose} labelledBy="auth-title" className="auth-modal">
        <span className="auth-modal__icon">
          <Cloud size={22} aria-hidden="true" />
        </span>
        <p className="modal-card__eyebrow">Conta e sincronização</p>
        <h2 id="auth-title">Nuvem ainda não configurada</h2>
        <p className="modal-card__lead">
          Defina <code>VITE_SUPABASE_URL</code> e{" "}
          <code>VITE_SUPABASE_PUBLISHABLE_KEY</code> no frontend, além de{" "}
          <code>SUPABASE_URL</code> e <code>SUPABASE_SERVICE_ROLE_KEY</code> no
          servidor. Sem isso, o histórico continua apenas neste navegador.
        </p>
        <button type="button" className="btn btn--secondary btn--block" onClick={onClose}>
          Entendi
        </button>
      </Modal>
    );
  }

  if (signedIn) {
    return (
      <Modal onClose={onClose} labelledBy="auth-title" className="auth-modal">
        <span className="auth-modal__icon auth-modal__icon--ok">
          <ShieldCheck size={22} aria-hidden="true" />
        </span>
        <p className="modal-card__eyebrow">Conta conectada</p>
        <h2 id="auth-title">{user.displayName}</h2>
        <p className="modal-card__lead">{user.email}</p>

        <div className="auth-modal__benefits">
          <span>
            <Cloud size={15} aria-hidden="true" /> Histórico e imagens salvos no
            Supabase
          </span>
          <span>
            <KeyRound size={15} aria-hidden="true" /> Preços e chat com contexto
            persistente
          </span>
        </div>

        <button
          type="button"
          className="btn btn--secondary btn--block"
          disabled={busy}
          onClick={() => {
            setBusy(true);
            void onSignOut()
              .then(onClose)
              .finally(() => setBusy(false));
          }}
        >
          {busy ? <Loader2 size={16} className="spin" /> : <LogOut size={16} />}
          Sair da conta
        </button>
      </Modal>
    );
  }

  return (
    <Modal onClose={onClose} labelledBy="auth-title" className="auth-modal">
      <span className="auth-modal__icon">
        <ShieldCheck size={22} aria-hidden="true" />
      </span>
      <p className="modal-card__eyebrow">Histórico sincronizado</p>
      <h2 id="auth-title">
        {mode === "signup"
          ? "Criar conta"
          : mode === "reset"
            ? "Recuperar senha"
            : "Entrar na sua conta"}
      </h2>
      <p className="modal-card__lead">
        {mode === "signup"
          ? "Suas análises, imagens, pesquisas de preço e conversas ficam salvas com segurança."
          : mode === "reset"
            ? "Informe o e-mail cadastrado para receber o link de recuperação."
            : "Acesse o histórico em nuvem, a pesquisa de preços e o chat por objeto."}
      </p>

      <div className="auth-tabs" role="tablist" aria-label="Modo de acesso">
        <button
          type="button"
          role="tab"
          aria-selected={mode === "signin"}
          className={mode === "signin" ? "is-active" : ""}
          onClick={() => switchMode("signin")}
        >
          Entrar
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === "signup"}
          className={mode === "signup" ? "is-active" : ""}
          onClick={() => switchMode("signup")}
        >
          Criar conta
        </button>
      </div>

      <form className="auth-form" onSubmit={(event) => void handleSubmit(event)}>
        {mode === "signup" && (
          <label className="auth-field">
            <span>Nome</span>
            <input
              type="text"
              autoComplete="name"
              value={displayName}
              maxLength={60}
              onChange={(event) => setDisplayName(event.target.value)}
              placeholder="Como devemos chamar você"
            />
          </label>
        )}

        <label className="auth-field">
          <span>E-mail</span>
          <span className="auth-field__control">
            <Mail size={15} aria-hidden="true" />
            <input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="voce@exemplo.com"
            />
          </span>
        </label>

        {mode !== "reset" && (
          <label className="auth-field">
            <span>Senha</span>
            <span className="auth-field__control">
              <KeyRound size={15} aria-hidden="true" />
              <input
                type="password"
                required
                minLength={6}
                autoComplete={mode === "signup" ? "new-password" : "current-password"}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="Mínimo de 6 caracteres"
              />
            </span>
          </label>
        )}

        {(localError || error) && (
          <p className="auth-form__error" role="alert">
            {localError ?? error}
          </p>
        )}
        {notice && (
          <p className="auth-form__notice" role="status">
            {notice}
          </p>
        )}

        <button type="submit" className="btn btn--primary btn--block" disabled={busy}>
          {busy ? (
            <Loader2 size={16} className="spin" aria-hidden="true" />
          ) : mode === "signup" ? (
            <UserPlus size={16} aria-hidden="true" />
          ) : (
            <LogIn size={16} aria-hidden="true" />
          )}
          {mode === "signup"
            ? "Criar conta"
            : mode === "reset"
              ? "Enviar link"
              : "Entrar"}
        </button>
      </form>

      <div className="auth-form__links">
        {mode === "signin" ? (
          <button type="button" onClick={() => switchMode("reset")}>
            Esqueci minha senha
          </button>
        ) : (
          <button type="button" onClick={() => switchMode("signin")}>
            Voltar para entrar
          </button>
        )}
      </div>

      <p className="auth-modal__legal">
        A senha é gerenciada pelo Supabase Auth. O servidor nunca recebe sua senha
        nem expõe chaves privadas no navegador.
      </p>
    </Modal>
  );
}
