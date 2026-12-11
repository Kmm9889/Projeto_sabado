import {
  Camera,
  Cpu,
  ImagePlus,
  Layers,
  ScanEye,
  ShieldCheck,
  Sparkles,
  Zap,
} from "lucide-react";
import "./WelcomeScreen.css";

interface WelcomeScreenProps {
  onStart: () => void;
  onUpload: () => void;
}

const capabilities = [
  {
    index: "01",
    icon: Cpu,
    title: "Detecção local",
    description:
      "O modelo identifica objetos diretamente no seu navegador, sem enviar quadros contínuos da câmera para a nuvem.",
    tag: "MediaPipe · EfficientDet",
  },
  {
    index: "02",
    icon: Sparkles,
    title: "Contexto com IA",
    description:
      "Selecione um objeto e receba descrição, função, materiais, componentes, curiosidades e aplicações em português.",
    tag: "OpenAI Vision",
  },
  {
    index: "03",
    icon: ShieldCheck,
    title: "Histórico privado",
    description:
      "As análises ficam salvas no seu próprio navegador. Você pode abrir, excluir ou limpar tudo quando quiser.",
    tag: "IndexedDB local",
  },
];

export function WelcomeScreen({ onStart, onUpload }: WelcomeScreenProps) {
  return (
    <main className="welcome">
      <div className="welcome__inner">
        <section className="welcome__hero">
          <p className="eyebrow">
            <span className="eyebrow__dot" aria-hidden="true" />
            Visão computacional · tempo real
          </p>

          <h1 className="welcome__title">
            Enxergue
            <br />
            <span className="gradient-text">além do óbvio.</span>
          </h1>

          <p className="welcome__lead">
            Aponte a câmera para o mundo ao seu redor. O Visual AI reconhece
            objetos em tempo real no seu dispositivo e revela o que cada detalhe
            esconde com inteligência artificial.
          </p>

          <div className="welcome__actions">
            <button type="button" className="btn btn--primary btn--lg" onClick={onStart}>
              <Camera size={18} aria-hidden="true" />
              Começar a analisar
            </button>
            <button type="button" className="btn btn--secondary btn--lg" onClick={onUpload}>
              <ImagePlus size={18} aria-hidden="true" />
              Enviar uma imagem
            </button>
          </div>

          <div className="welcome__trust">
            <span>
              <ShieldCheck size={14} aria-hidden="true" />
              Detecção no dispositivo
            </span>
            <span>
              <Zap size={14} aria-hidden="true" />
              Resultado em tempo real
            </span>
            <span>
              <Layers size={14} aria-hidden="true" />
              80 categorias COCO
            </span>
          </div>
        </section>

        <div className="vision-visual" aria-hidden="true">
          <div className="vision-visual__halo" />
          <div className="vision-orbit vision-orbit--outer" />
          <div className="vision-orbit vision-orbit--middle" />
          <div className="vision-orbit vision-orbit--inner" />

          <div className="vision-frame">
            <div className="vision-frame__bar">
              <span className="vision-frame__mode">
                <span className="status-dot status-dot--live" />
                MODO VISÃO
              </span>
              <span className="vision-frame__local">LOCAL / PRIVADO</span>
            </div>

            <div className="vision-frame__stage">
              <div className="vision-frame__grid" />
              <div className="vision-frame__lens">
                <span className="vision-frame__ring vision-frame__ring--outer" />
                <span className="vision-frame__ring vision-frame__ring--inner" />
                <span className="vision-frame__iris">
                  <ScanEye size={46} strokeWidth={1.2} />
                </span>
                <span className="vision-frame__cross vision-frame__cross--x" />
                <span className="vision-frame__cross vision-frame__cross--y" />
              </div>
              <span className="vision-corner vision-corner--tl" />
              <span className="vision-corner vision-corner--tr" />
              <span className="vision-corner vision-corner--bl" />
              <span className="vision-corner vision-corner--br" />
              <span className="vision-frame__coordinate vision-frame__coordinate--a">
                VISION · 01
              </span>
              <span className="vision-frame__coordinate vision-frame__coordinate--b">
                SIGNAL OK
              </span>
            </div>

            <div className="vision-frame__bottom">
              <span>
                <Cpu size={13} />
                MediaPipe
              </span>
              <span className="vision-frame__divider" />
              <span>
                <Sparkles size={13} />
                IA sob demanda
              </span>
            </div>
          </div>

          <div className="float-chip float-chip--one">
            <span className="float-chip__icon">
              <Camera size={15} />
            </span>
            <span>
              <strong>Pronto para ver</strong>
              <small>câmera do dispositivo</small>
            </span>
          </div>

          <div className="float-chip float-chip--two">
            <span className="float-chip__icon float-chip__icon--violet">
              <Layers size={15} />
            </span>
            <span>
              <strong>80 categorias</strong>
              <small>modelo COCO local</small>
            </span>
          </div>

          <div className="float-chip float-chip--three">
            <span className="float-chip__icon float-chip__icon--lime">
              <ShieldCheck size={15} />
            </span>
            <span>
              <strong>Só você</strong>
              <small>vídeo permanece local</small>
            </span>
          </div>
        </div>
      </div>

      <section className="capabilities" aria-label="Como o Visual AI funciona">
        {capabilities.map((capability) => {
          const Icon = capability.icon;
          return (
            <article key={capability.index} className="capability-card">
              <span className="capability-card__index">{capability.index}</span>
              <span className="capability-card__icon">
                <Icon size={20} aria-hidden="true" />
              </span>
              <h2>{capability.title}</h2>
              <p>{capability.description}</p>
              <span className="capability-card__tag">{capability.tag}</span>
            </article>
          );
        })}
      </section>

      <footer className="welcome__footer">
        <span>Visual AI · Visão computacional acessível</span>
        <span className="welcome__footer-dot" aria-hidden="true" />
        <span>Funciona melhor em navegadores modernos com HTTPS ou localhost</span>
      </footer>
    </main>
  );
}
