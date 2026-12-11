import { describe, it, expect } from "vitest";
import type { ObjectAnalysis } from "../types";
import { objectAnalysisToText } from "../utils/format";

// Test the objectAnalysisToText function
describe("objectAnalysisToText", () => {
  const sampleAnalysis: ObjectAnalysis = {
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
  };

  it("renders basic analysis text with confidence and status", () => {
    const result = objectAnalysisToText(sampleAnalysis);
    expect(result).toContain("Fone de ouvido");
    expect(result).toContain("eletrônico");
    expect(result).toContain("Alta"); // confidenceLabel returns "Alta" (capitalized)
    // Status is appended to confidence line: "Confiança da análise: Alta · confirmed"
    expect(result).toContain("Alta · confirmed");
    expect(result).toContain("Descrição:");
    expect(result).toContain("Fone de ouvido com microfone e controle remoto");
  });

  it("handles unidentified status in confidence line", () => {
    const unidentifiedAnalysis: ObjectAnalysis = {
      ...sampleAnalysis,
      statusIdentificacao: "unidentified",
      nome: "Objeto não identificado",
      descricao: "Não foi possível identificar o objeto",
      avisoIncerteza: "Imagem desfocada, sem detalhes suficientes",
      motivoStatus: "Evidência visual insuficiente",
    };

    const result = objectAnalysisToText(unidentifiedAnalysis);
    expect(result).toContain("Objeto não identificado");
    expect(result).toContain("Imagem desfocada");
    // Status is appended to confidence line: "Confiança da análise: Alta · unidentified"
    expect(result).toContain("Alta · unidentified");
  });

  it("handles probable status", () => {
    const probableAnalysis: ObjectAnalysis = {
      ...sampleAnalysis,
      statusIdentificacao: "probable",
      avisoIncerteza: "Possível identificação, mas falta detalhe angular",
      motivoStatus: "Identificação provável, mas ainda há limitações visuais",
    };

    const result = objectAnalysisToText(probableAnalysis);
    expect(result).toContain("Alta · probable");
  });

  it("handles uncertain status", () => {
    const uncertainAnalysis: ObjectAnalysis = {
      ...sampleAnalysis,
      statusIdentificacao: "uncertain",
      avisoIncerteza: "Dúvida sobre a classe do objeto",
      motivoStatus: "Evidência visual ambígua",
    };

    const result = objectAnalysisToText(uncertainAnalysis);
    expect(result).toContain("Alta · uncertain");
  });
});
