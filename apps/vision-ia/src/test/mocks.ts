// Test server mock for API calls using MSW (Mock Service Worker)
// @ts-nocheck - test utilities, types inferred from usage
import { setupServer } from "msw";

export const server = setupServer();

// Health check endpoint
server.use(
  "/api/health",
  async (req, res, ctx) => {
    const authHeader = req.headers.get("authorization");
    if (!authHeader || authHeader.includes("invalid")) {
      return res(ctx.status(401), ctx.json({ ok: false, ai: false }));
    }
    return res(ctx.status(200), ctx.json({ ok: true, ai: true, model: "qwen/qwen3.8-27b" }));
  },
);

// Analyze object endpoint
server.use(
  "/api/analyze",
  async (req, res, ctx) => {
    const body = (await req.json()) as { kind: string };
    const { kind } = body;

    if (kind === "object") {
      return res(
        ctx.status(200),
        ctx.json({
          kind: "object",
          analysis: {
            objetoIdentificado: true,
            statusIdentificacao: "confirmed",
            nome: "Fone de ouvido",
            categoria: "eletrônico",
            confiancaAnalise: "alta",
            descricao: "Fone de ouvido com microfone e controle remoto",
            funcao: "Permitir ouvir áudio e fazer chamadas",
            comoFunciona: "Converte ondas de som em sinais elétricos",
            caracteristicas: ["Alta qualidade de som", "Controle de volume"],
            materiais: ["Plástico", "Metal"],
            marcasModelos: ["Marca X"],
            componentes: ["Driver", "Microfone"],
            curiosidades: ["Curiosidade de teste"],
            aplicacoes: ["Aplicação de teste"],
            historia: "História de teste",
            avisoIncerteza: "",
            motivoStatus: "Identificação confirmada",
            rotuloLocal: "teste",
          },
          meta: { model: "qwen/qwen3.8-27b", elapsedMs: 1200 },
        }),
      );
    }

    if (kind === "scene") {
      return res(
        ctx.status(200),
        ctx.json({
          kind: "scene",
          analysis: {
            objetoIdentificado: true,
            titulo: "Cena de teste",
            resumo: "Resumo da cena de teste",
            objetos: [
              { nome: "Objeto 1", categoria: "eletrônico", descricao: "Descrição do objeto 1", confianca: "alta" as const },
            ],
            contexto: "Contexto da cena",
            curiosidades: ["Curiosidade da cena"],
            avisoIncerteza: "",
          },
          meta: { model: "qwen/qwen3.8-27b", elapsedMs: 1500 },
        }),
      );
    }

    return res(ctx.status(200), ctx.json({ ok: false }));
  },
);
