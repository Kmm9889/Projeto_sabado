import { useCallback, useEffect, useRef, useState } from "react";
import { AuthModal } from "./components/AuthModal";
import { HistoryDrawer } from "./components/HistoryDrawer";
import { HistoryDetailModal } from "./components/HistoryDetailModal";
import { Header } from "./components/Header";
import { PermissionModal } from "./components/PermissionModal";
import { SettingsModal } from "./components/SettingsModal";
import { StudioScreen } from "./components/StudioScreen";
import { ToastViewport } from "./components/Toast";
import { WelcomeScreen } from "./components/WelcomeScreen";
import { useAiHealth } from "./hooks/useAiHealth";
import { useAuth } from "./hooks/useAuth";
import { useHistory } from "./hooks/useHistory";
import { useSettings } from "./hooks/useSettings";
import { useToasts } from "./hooks/useToasts";
import { processUploadedFile } from "./services/imageService";
import type { HistoryRecord, UploadedImage } from "./types";
import "./App.css";

type Screen = "welcome" | "studio";

export default function App() {
  const [screen, setScreen] = useState<Screen>("welcome");
  const [permissionOpen, setPermissionOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [detailRecord, setDetailRecord] = useState<HistoryRecord | null>(null);
  const [uploadedImage, setUploadedImage] = useState<UploadedImage | null>(null);
  const [pendingCamera, setPendingCamera] = useState(false);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const health = useAiHealth();
  const auth = useAuth();
  const history = useHistory(auth.status === "signed_in");
  const settings = useSettings();
  const toasts = useToasts();

  const notify = toasts.push;

  useEffect(() => {
    if (auth.status === "signed_in" && auth.user) {
      notify(
        "success",
        `Conectado como ${auth.user.displayName}`,
        "Histórico, imagens, preços e conversas agora são salvos na nuvem.",
      );
    }
    // A notificação deve ocorrer apenas na transição de entrada.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auth.status, auth.user?.id]);

  const openFilePicker = useCallback(() => {
    if (uploading) return;
    fileInputRef.current?.click();
  }, [uploading]);

  const handleFileSelected = useCallback(
    async (file: File) => {
      setUploading(true);
      try {
        const processed = await processUploadedFile(file);
        setUploadedImage(processed);
        setPendingCamera(false);
        setPermissionOpen(false);
        setScreen("studio");
        notify(
          "success",
          "Imagem carregada",
          `${processed.width} × ${processed.height} px · pronta para detectar objetos.`,
        );
      } catch (error) {
        notify(
          "error",
          "Não foi possível carregar a imagem",
          error instanceof Error
            ? error.message
            : "Use uma imagem JPG, PNG ou WebP com boa iluminação.",
        );
      } finally {
        setUploading(false);
      }
    },
    [notify],
  );

  const handleStartCameraFlow = useCallback(() => {
    setPermissionOpen(true);
  }, []);

  const handleAllowCamera = useCallback(() => {
    setPermissionOpen(false);
    setUploadedImage(null);
    setPendingCamera(true);
    setScreen("studio");
  }, []);

  const handlePermissionUpload = useCallback(() => {
    setPermissionOpen(false);
    openFilePicker();
  }, [openFilePicker]);

  const handleHome = useCallback(() => {
    setScreen("welcome");
    setUploadedImage(null);
    setPendingCamera(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
    // O StudioScreen é desmontado e libera a câmera automaticamente.
  }, []);

  const handleOpenHistory = useCallback(() => {
    setHistoryOpen(true);
    void history.refresh();
  }, [history]);

  const handleOpenRecord = useCallback((record: HistoryRecord) => {
    setHistoryOpen(false);
    setDetailRecord(record);
  }, []);

  const handleRemoveRecord = useCallback(
    async (id: string) => {
      await history.removeRecord(id);
    },
    [history],
  );

  const handleClearHistory = useCallback(async () => {
    await history.clearAll();
  }, [history]);

  return (
    <div className="app-shell">
      <div className="ambient" aria-hidden="true" />

      <Header
        screen={screen}
        health={health.health}
        historyCount={history.records.length}
        authStatus={auth.status}
        user={auth.user}
        onHome={handleHome}
        onOpenHistory={handleOpenHistory}
        onOpenSettings={() => setSettingsOpen(true)}
        onOpenAuth={() => setAuthOpen(true)}
      />

      <div className="app-main">
        {screen === "welcome" ? (
          <WelcomeScreen onStart={handleStartCameraFlow} onUpload={openFilePicker} />
        ) : (
          <StudioScreen
            autoStartCamera={pendingCamera}
            uploadedImage={uploadedImage}
            onRequestUpload={openFilePicker}
            onClearUploadedImage={() => setUploadedImage(null)}
            health={health.health}
            refreshHealth={() => {
              void health.check();
            }}
            settings={settings.settings}
            onAddHistory={history.addRecord}
            cloudAvailable={auth.status === "signed_in"}
            historyCount={history.records.length}
            onOpenAuth={() => setAuthOpen(true)}
            onOpenHistory={handleOpenHistory}
            notify={notify}
            onOpenSettings={() => setSettingsOpen(true)}
          />
        )}
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/*"
        className="sr-only"
        aria-hidden="true"
        tabIndex={-1}
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) {
            void handleFileSelected(file);
          }
        }}
      />

      {permissionOpen && (
        <PermissionModal
          onAllow={handleAllowCamera}
          onUpload={handlePermissionUpload}
          onClose={() => setPermissionOpen(false)}
        />
      )}

      <HistoryDrawer
        open={historyOpen}
        records={history.records}
        loading={history.loading}
        error={history.error}
        supported={history.supported}
        onClose={() => setHistoryOpen(false)}
        onOpenRecord={handleOpenRecord}
        onRemove={handleRemoveRecord}
        onClearAll={handleClearHistory}
        onRefresh={history.refresh}
        notify={notify}
      />

      {settingsOpen && (
        <SettingsModal
          settings={settings.settings}
          onChange={settings.updateSettings}
          onReset={settings.resetSettings}
          health={health.health}
          onRefreshHealth={health.check}
          onClose={() => setSettingsOpen(false)}
        />
      )}

      {detailRecord && (
        <HistoryDetailModal
          record={detailRecord}
          cloudAvailable={auth.status === "signed_in"}
          onOpenAuth={() => {
            setDetailRecord(null);
            setAuthOpen(true);
          }}
          onClose={() => setDetailRecord(null)}
          notify={notify}
        />
      )}

      {authOpen && (
        <AuthModal
          status={auth.status}
          configured={auth.configured}
          user={auth.user}
          error={auth.error}
          onClearError={auth.clearError}
          onSignIn={auth.signIn}
          onSignUp={auth.signUp}
          onSignOut={auth.signOut}
          onResetPassword={auth.resetPassword}
          onClose={() => setAuthOpen(false)}
        />
      )}

      <ToastViewport toasts={toasts.toasts} onDismiss={toasts.dismiss} />

      {uploading && (
        <div className="app-busy" role="status" aria-live="polite">
          <span className="spinner" aria-hidden="true" />
          Preparando a imagem…
        </div>
      )}
    </div>
  );
}
