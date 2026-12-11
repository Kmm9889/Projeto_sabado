import {
  BadgeCheck,
  BookOpen,
  CircleAlert,
  ExternalLink,
  Globe,
  Loader2,
  MessageCircle,
  PackageSearch,
  Send,
  Sparkles,
  Tag,
  Wrench,
} from "lucide-react";
import React, { useEffect, useMemo, useRef, useState } from "react";
import type {
  AnalysisConfidence,
  ChatMessage,
  ObjectAnalysis,
  PriceSearchResult,
  SceneAnalysis,
  SourceReference,
} from "../types";
import { askObjectChat, fetchChatMessages, researchObjectPrices } from "../services/platformService";
import { confidenceLabel as confidenceLabelText, formatDateTime } from "../utils/format";
import "./ResultTabs.css";

type TabId = "overview" | "features" | "operation" | "history" | "prices" | "chat" | "sources";

export interface ResultTabsProps {
  kind: "object" | "scene";
  analysis?: ObjectAnalysis | SceneAnalysis | null;
  objectAnalysis?: ObjectAnalysis | null;
  sceneAnalysis?: SceneAnalysis | null;
  title?: string;
  category?: string;
  score?: number;
  uncertain?: boolean;
  meta?: string;
  analysisId?: string | null;
  cloudAvailable?: boolean;
  onOpenAuth: () => void;
  notify: (type: "success" | "error" | "info", title: string, description?: string) => void;
  onOpenSettings?: () => void;
}

function isObjectAnalysis(value: unknown): value is ObjectAnalysis {
  return typeof value === "object" && value !== null && "nome" in (value as Record<string, unknown>) && "caracteristicas" in (value as Record<string, unknown>);
}
function isSceneAnalysis(value: unknown): value is SceneAnalysis {
  return typeof value === "object" && value !== null && "resumo" in (value as Record<string, unknown>) && "objetos" in (value as Record<string, unknown>);
}
function confidenceTone(conf: AnalysisConfidence | string | undefined): "alta" | "media" | "baixa" {
  if (conf === "alta" || conf === "media" || conf === "baixa") return conf;
  return "baixa";
}
function formatPrice(value: number | null, currency = "BRL"): string {
  if (value === null || !Number.isFinite(value)) return "Preço não informado";
  try { return new Intl.NumberFormat("pt-BR", { style: "currency", currency }).format(value); } catch { return `R$ ${value.toFixed(2)}`; }
}
function priceStatusLabel(status: PriceSearchResult["status"]): string {
  switch (status) {
    case "ok": return "Pesquisa concluída";
    case "empty": return "Nenhum resultado encontrado";
    case "unconfigured": return "Pesquisa não configurada";
    case "error": return "Erro na pesquisa";
    default: return "Status desconhecido";
  }
}
function Section({ title, children, note }: { title: string; children: React.ReactNode; note?: string }) {
  return <section className="result-section"><h4>{title}</h4>{note ? <p className="result-section__note">{note}</p> : null}{children}</section>;
}
function Chips({ items }: { items: string[] }) {
  if (!items?.length) return <p className="result-section__note">Não informado pela análise.</p>;
  return <ul className="result-chips">{items.map((item) => <li key={item}>{item}</li>)}</ul>;
}
function Bullets({ items }: { items: string[] }) {
  if (!items?.length) return <p className="result-section__note">Nenhum item disponível.</p>;
  return <ul className="result-bullets">{items.map((item) => <li key={item}>{item}</li>)}</ul>;
}

export function ResultTabs({ kind, analysis, objectAnalysis, sceneAnalysis, title, category, score, uncertain, meta, analysisId, cloudAvailable = false, onOpenAuth, notify }: ResultTabsProps) {
  const resolvedObject = useMemo(() => {
    if (objectAnalysis && isObjectAnalysis(objectAnalysis)) return objectAnalysis;
    if (kind === "object" && isObjectAnalysis(analysis)) return analysis;
    // also accept when kind is passed but analysis is object-shaped
    if (isObjectAnalysis(analysis)) return analysis;
    return null;
  }, [analysis, kind, objectAnalysis]);

  const resolvedScene = useMemo(() => {
    if (sceneAnalysis && isSceneAnalysis(sceneAnalysis)) return sceneAnalysis;
    if (kind === "scene" && isSceneAnalysis(analysis)) return analysis;
    if (!resolvedObject && isSceneAnalysis(analysis)) return analysis;
    return null;
  }, [analysis, kind, sceneAnalysis, resolvedObject]);

  const [activeTab, setActiveTab] = useState<TabId>("overview");
  const [priceState, setPriceState] = useState<{ status: "idle" | "loading" | "ready"; result: PriceSearchResult | null; error: string | null }>({ status: "idle", result: null, error: null });
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [chatInput, setChatInput] = useState("");
  const [chatLoading, setChatLoading] = useState(false);
  const [chatLoadingHistory, setChatLoadingHistory] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => { setActiveTab("overview"); }, [analysisId, resolvedObject?.nome, resolvedScene?.titulo]);
  useEffect(() => { setPriceState({ status: "idle", result: null, error: null }); }, [analysisId, resolvedObject?.nome, title]);

  useEffect(() => {
    let cancelled = false;
    async function loadHistory() {
      if (kind !== "object" || !analysisId || !cloudAvailable) { setChatMessages([]); return; }
      setChatLoadingHistory(true);
      try {
        const messages = await fetchChatMessages(analysisId);
        if (!cancelled) setChatMessages(messages);
      } catch (error) {
        if (!cancelled) setChatError(error instanceof Error ? error.message : "Não foi possível carregar o histórico do chat.");
      } finally {
        if (!cancelled) setChatLoadingHistory(false);
      }
    }
    void loadHistory();
    return () => { cancelled = true; };
  }, [analysisId, cloudAvailable, kind]);

  useEffect(() => { chatEndRef.current?.scrollIntoView({ block: "end" }); }, [chatMessages, chatLoading]);

  const tabs = useMemo(() => {
    const common: Array<{ id: TabId; label: string; icon: React.ComponentType<{ size?: number }> }> = [
      { id: "overview", label: "Visão geral", icon: Sparkles },
      { id: "features", label: "Características", icon: Tag },
      { id: "operation", label: "Funcionamento", icon: Wrench },
      { id: "history", label: "História e curiosidades", icon: BookOpen },
    ];
    if (kind === "object" || resolvedObject) {
      common.push({ id: "prices", label: "Preço e onde comprar", icon: PackageSearch });
      common.push({ id: "chat", label: "Pergunte à IA", icon: MessageCircle });
    }
    common.push({ id: "sources", label: "Fontes", icon: Globe });
    return common;
  }, [kind, resolvedObject]);

  const handleSearchPrices = async () => {
    if (!resolvedObject) return;
    setPriceState({ status: "loading", result: null, error: null });
    try {
      const result = await researchObjectPrices({
        analysisId: analysisId ?? undefined,
        title: resolvedObject.nome || title || "Objeto",
        category: resolvedObject.categoria || category,
        analysis: resolvedObject,
      });
      setPriceState({ status: "ready", result, error: null });
      if (result.status === "error") notify("error", "Pesquisa de preços falhou", result.message);
      else if (result.status === "unconfigured") notify("info", "Pesquisa não configurada", result.message);
      else if (result.status === "empty") notify("info", "Nenhuma oferta encontrada", result.message);
      else notify("success", "Pesquisa de preços concluída", `${result.offers.length} resultado(s) encontrado(s).`);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Falha ao pesquisar preços.";
      setPriceState({ status: "ready", result: null, error: message });
      notify("error", "Pesquisa de preços falhou", message);
    }
  };

  const handleSendChat = async (preset?: string) => {
    const message = (preset ?? chatInput).trim();
    if (!message || !resolvedObject || chatLoading) return;
    setChatError(null);
    setChatLoading(true);
    const optimistic: ChatMessage = { id: `local-${Date.now()}`, role: "user", content: message, createdAt: new Date().toISOString(), sources: [] };
    setChatMessages((prev) => [...prev, optimistic]);
    setChatInput("");
    try {
      const response = await askObjectChat({ analysisId: analysisId ?? undefined, analysis: resolvedObject, title: resolvedObject.nome || title || "Objeto", message });
      setChatMessages((prev) => [...prev, response.reply]);
    } catch (error) {
      const msg = error instanceof Error ? error.message : "Não foi possível obter resposta da IA.";
      setChatError(msg);
      notify("error", "Chat indisponível", msg);
    } finally {
      setChatLoading(false);
    }
  };

  const headerTitle = resolvedObject?.nome || resolvedScene?.titulo || title || "Resultado";
  const headerCategory = resolvedObject?.categoria || (kind === "scene" ? "Cena" : category || "Objeto");
  const headerConfidence = resolvedObject?.confiancaAnalise || (uncertain ? "baixa" : "media");
  const scoreValue = typeof score === "number" ? score : null;
  const priceResult = priceState.result;
  const sources: SourceReference[] = [];
  if (priceResult?.sources?.length) sources.push(...priceResult.sources);
  for (const msg of chatMessages) for (const src of msg.sources ?? []) if (!sources.some((s) => s.url === src.url)) sources.push(src);

  return (
    <div className="result-tabs">
      <div className="result-tabs__bar" role="tablist" aria-label="Detalhes da análise">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          return (
            <button type="button" key={tab.id} role="tab" aria-selected={activeTab === tab.id} className={activeTab === tab.id ? "is-active" : ""} onClick={() => setActiveTab(tab.id)}>
              <Icon size={14} aria-hidden="true" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      <div className="result-tabs__content" role="tabpanel">
        <div className="result-pane">
          <div className="result-headline">
            <span className={`result-badge result-badge--${confidenceTone(headerConfidence)}`}>
              <BadgeCheck size={13} aria-hidden="true" />
              Confiança {confidenceLabelText(confidenceTone(headerConfidence))}
            </span>
            {scoreValue !== null && scoreValue > 0 && <span className="result-score">Detecção local {Math.round(scoreValue * 100)}%</span>}
            {meta ? <span className="result-score">{meta}</span> : null}
          </div>

          {activeTab === "overview" && (
            <>
              <Section title="Identificação">
                <div className="result-meta-grid">
                  <div><span>Nome</span><strong>{headerTitle}</strong></div>
                  <div><span>Categoria</span><strong>{headerCategory}</strong></div>
                  <div><span>Tipo</span><strong>{kind === "object" ? "Objeto" : "Cena"}</strong></div>
                </div>
              </Section>
              {resolvedObject ? (
                <>
                  <Section title="Descrição detalhada"><p>{resolvedObject.descricao || "Descrição não disponível."}</p></Section>
                  {resolvedObject.avisoIncerteza ? <div className="result-alert result-alert--warn"><CircleAlert size={16} aria-hidden="true" /><p>{resolvedObject.avisoIncerteza}</p></div> : null}
                </>
              ) : resolvedScene ? (
                <>
                  <Section title="Resumo da cena"><p>{resolvedScene.resumo || "Resumo não disponível."}</p></Section>
                  <Section title="Contexto"><p>{resolvedScene.contexto || "Contexto não informado."}</p></Section>
                  {resolvedScene.avisoIncerteza ? <div className="result-alert result-alert--warn"><CircleAlert size={16} aria-hidden="true" /><p>{resolvedScene.avisoIncerteza}</p></div> : null}
                </>
              ) : (
                <div className="result-empty"><CircleAlert size={24} /><h5>Nenhuma análise disponível</h5><p>O resultado da IA não foi recebido corretamente. Tente analisar novamente.</p></div>
              )}
            </>
          )}

          {activeTab === "features" && (
            resolvedObject ? (
              <>
                <Section title="Características"><Bullets items={resolvedObject.caracteristicas} /></Section>
                <Section title="Materiais" note="Apenas quando a imagem ou o conhecimento seguro da classe permite."><Chips items={resolvedObject.materiais} /></Section>
                <Section title="Componentes"><Chips items={resolvedObject.componentes} /></Section>
                <Section title="Marcas e modelos" note="Mostrado somente quando há evidência visual ou referência confiável."><Chips items={resolvedObject.marcasModelos} /></Section>
              </>
            ) : resolvedScene ? (
              <Section title="Objetos identificados na cena">
                {resolvedScene.objetos.length ? (
                  <div className="scene-objects">
                    {resolvedScene.objetos.map((obj, idx) => (
                      <article className="scene-object" key={`${obj.nome}-${idx}`}>
                        <span className={`result-badge result-badge--${confidenceTone(obj.confianca)}`}>{confidenceLabelText(obj.confianca)}</span>
                        <h5>{obj.nome}</h5>
                        <div className="scene-object__category">{obj.categoria}</div>
                        <p>{obj.descricao}</p>
                      </article>
                    ))}
                  </div>
                ) : <p className="result-section__note">Nenhum objeto claramente identificado na cena.</p>}
              </Section>
            ) : null
          )}

          {activeTab === "operation" && (
            resolvedObject ? (
              <>
                <Section title="Para que serve"><p>{resolvedObject.funcao || "Não informado."}</p></Section>
                <Section title="Como funciona"><p>{resolvedObject.comoFunciona || "Não informado."}</p></Section>
                <Section title="Aplicações"><Bullets items={resolvedObject.aplicacoes} /></Section>
              </>
            ) : resolvedScene ? (
              <>
                <Section title="Contexto da cena"><p>{resolvedScene.contexto || "Não informado."}</p></Section>
                <Section title="Resumo"><p>{resolvedScene.resumo || "Não informado."}</p></Section>
              </>
            ) : null
          )}

          {activeTab === "history" && (
            resolvedObject ? (
              <>
                <Section title="História e origem"><p>{resolvedObject.historia || "História não informada para este item."}</p></Section>
                <Section title="Curiosidades"><Bullets items={resolvedObject.curiosidades} /></Section>
              </>
            ) : resolvedScene ? (
              <Section title="Curiosidades da cena"><Bullets items={resolvedScene.curiosidades} /></Section>
            ) : null
          )}

          {activeTab === "prices" && (
            !resolvedObject ? (
              <div className="result-empty"><PackageSearch size={24} /><h5>Pesquisa disponível para objetos</h5><p>A pesquisa de preços aparece quando a análise é de um objeto.</p></div>
            ) : (
              <>
                <div className="result-price-head">
                  <div>
                    <h4>Pesquisa real de preços</h4>
                    <p>Busca por ofertas e fontes reais. Preços só aparecem quando houver evidência no resultado.</p>
                  </div>
                  <button type="button" className="btn btn--secondary btn--sm" onClick={() => void handleSearchPrices()} disabled={priceState.status === "loading"}>
                    {priceState.status === "loading" ? <Loader2 size={14} className="spin" /> : <PackageSearch size={14} />}
                    {priceState.status === "loading" ? "Pesquisando..." : "Pesquisar preços"}
                  </button>
                </div>
                {priceState.error ? <div className="result-alert result-alert--error"><CircleAlert size={16} /><p>{priceState.error}</p></div> : null}
                {priceResult ? (
                  <>
                    <div className="result-price-status">
                      <span>{priceStatusLabel(priceResult.status)} · {priceResult.provider}</span>
                      <span>Consulta: {formatDateTime(Date.parse(priceResult.searchedAt) || Date.now())}</span>
                    </div>
                    {priceResult.message ? <div className="result-alert"><CircleAlert size={16} /><p>{priceResult.message}</p></div> : null}
                    {priceResult.comparison ? (
                      <div className="price-comparison">
                        <div><span>Mínimo</span><strong>{formatPrice(priceResult.comparison.min)}</strong></div>
                        <div><span>Mediana</span><strong>{formatPrice(priceResult.comparison.median)}</strong></div>
                        <div><span>Máximo</span><strong>{formatPrice(priceResult.comparison.max)}</strong></div>
                        <p>Comparação baseada em {priceResult.comparison.sampleSize} oferta(s) com preço identificado.</p>
                      </div>
                    ) : null}
                    {priceResult.offers.length ? (
                      <ul className="offer-list">
                        {priceResult.offers.map((offer) => (
                          <li className="offer-card" key={offer.id}>
                            <div className="offer-card__head">
                              <span className="offer-card__store"><Globe size={12} /> {offer.store}</span>
                              <span className="offer-card__date">{formatDateTime(Date.parse(offer.observedAt) || Date.now())}</span>
                            </div>
                            <h5>{offer.title}</h5>
                            <div className="offer-card__price">
                              <strong className={offer.price === null ? "offer-card__price--unknown" : ""}>{formatPrice(offer.price, offer.currency)}</strong>
                              <span className="offer-card__condition">{offer.condition === "novo" ? "Novo" : offer.condition === "usado" ? "Usado" : offer.condition === "recondicionado" ? "Recondicionado" : "Condição não informada"}</span>
                            </div>
                            {offer.snippet ? <p>{offer.snippet}</p> : null}
                            <div className="offer-card__footer">
                              <span>{offer.availability === "em_estoque" ? "Disponível" : offer.availability === "esgotado" ? "Esgotado" : "Disponibilidade não informada"}</span>
                              <a href={offer.url} target="_blank" rel="noreferrer noopener">Abrir fonte <ExternalLink size={12} /></a>
                            </div>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <div className="result-empty"><PackageSearch size={24} /><h5>Nenhuma oferta com preço confirmado</h5><p>Quando a busca não encontrar preço confiável, os resultados aparecem como fontes informativas.</p></div>
                    )}
                  </>
                ) : (
                  <div className="result-empty"><PackageSearch size={24} /><h5>Pronto para pesquisar</h5><p>Clique em “Pesquisar preços” para consultar lojas e fontes reais.</p></div>
                )}
                <p className="result-footnote">Os preços podem mudar. Confirme no site da loja antes de comprar.</p>
              </>
            )
          )}

          {activeTab === "chat" && (
            !resolvedObject ? (
              <div className="result-empty"><MessageCircle size={24} /><h5>Chat disponível para objetos</h5><p>O chat usa o contexto da análise do objeto.</p></div>
            ) : (
              <div className="result-chat">
                <Section title="Pergunte à IA" note="O chat usa o contexto do objeto identificado. Perguntas sobre preço/disponibilidade podem usar pesquisa web.">
                  {!cloudAvailable && !analysisId ? (
                    <div className="result-alert"><CircleAlert size={16} /><p>Você pode usar o chat sem login. Para salvar o histórico no Supabase, entre na sua conta. <button type="button" className="result-inline-link" onClick={onOpenAuth}>Entrar</button></p></div>
                  ) : null}
                  <div className="chat-log">
                    {chatLoadingHistory ? <p className="result-section__note">Carregando histórico...</p> : null}
                    {!chatLoadingHistory && chatMessages.length === 0 ? (
                      <div className="chat-empty">
                        <p>Exemplos:</p>
                        <div className="chat-suggestions">
                          {["Para que serve esse objeto?", "Como ele funciona?", "Quais cuidados devo ter?", "Onde posso comprar um parecido?"].map((suggestion) => (
                            <button key={suggestion} type="button" onClick={() => void handleSendChat(suggestion)}>{suggestion}</button>
                          ))}
                        </div>
                      </div>
                    ) : null}
                    {chatMessages.map((msg) => (
                      <div key={msg.id} className={`chat-message chat-message--${msg.role}`}>
                        <span className="chat-message__role">{msg.role === "user" ? "Você" : "Visual AI"}</span>
                        <div className="chat-message__bubble">
                          <p>{msg.content}</p>
                          {msg.sources?.length ? (
                            <div className="chat-message__sources">
                              {msg.sources.slice(0, 4).map((src, i) => (
                                <a key={`${msg.id}-${i}`} href={src.url} target="_blank" rel="noreferrer noopener"><ExternalLink size={11} /> {src.publisher || `Fonte ${i + 1}`}</a>
                              ))}
                            </div>
                          ) : null}
                        </div>
                      </div>
                    ))}
                    {chatLoading ? <div className="chat-message chat-message--assistant"><span className="chat-message__role">Visual AI</span><div className="chat-message__bubble chat-message__bubble--typing"><span /><span /><span /></div></div> : null}
                    <div ref={chatEndRef} />
                  </div>
                  {chatError ? <div className="result-alert result-alert--error"><CircleAlert size={16} /><p>{chatError}</p></div> : null}
                  <div className="chat-composer">
                    <textarea value={chatInput} onChange={(e) => setChatInput(e.target.value)} placeholder="Pergunte sobre o objeto identificado..." rows={2}
                      onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void handleSendChat(); } }} />
                    <button type="button" className="chat-composer__send" onClick={() => void handleSendChat()} disabled={chatLoading || !chatInput.trim()} aria-label="Enviar pergunta">
                      {chatLoading ? <Loader2 size={16} className="spin" /> : <Send size={16} />}
                    </button>
                  </div>
                </Section>
              </div>
            )
          )}

          {activeTab === "sources" && (
            <Section title="Fontes e referências" note="As fontes abaixo vêm da pesquisa de preços/chat quando disponíveis. A análise visual da IA não substitui confirmação em fontes oficiais.">
              {sources.length ? (
                <ul className="source-list">
                  {sources.map((src, idx) => (
                    <li key={`${src.url}-${idx}`} className="source-item">
                      <div className="source-item__icon"><Globe size={14} /></div>
                      <div>
                        <div className="source-item__title"><a href={src.url} target="_blank" rel="noreferrer noopener">{src.title} <ExternalLink size={12} /></a></div>
                        <div className="source-item__meta"><span>{src.publisher || "Fonte web"}</span><span>{formatDateTime(Date.parse(src.accessedAt) || Date.now())}</span></div>
                        {src.snippet ? <p className="source-item__snippet">{src.snippet}</p> : null}
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="result-empty"><Globe size={24} /><h5>Nenhuma fonte externa carregada</h5><p>Use a aba “Preço e onde comprar” ou faça perguntas no chat para coletar fontes reais.</p></div>
              )}
              <p className="result-footnote">Modelo/IA: {meta || "informação indisponível"}. A detecção local (COCO) e a análise por IA são etapas diferentes.</p>
            </Section>
          )}
        </div>
      </div>
    </div>
  );
}
