const stringArraySchema = {
  type: "array",
  items: { type: "string" },
  maxItems: 12,
} as const;

export const objectAnalysisSchema = {
  type: "object",
  additionalProperties: false,
  required: [
    "objetoIdentificado",
    "statusIdentificacao",
    "nome",
    "categoria",
    "confiancaAnalise",
    "descricao",
    "funcao",
    "comoFunciona",
    "caracteristicas",
    "materiais",
    "marcasModelos",
    "componentes",
    "curiosidades",
    "aplicacoes",
    "historia",
    "avisoIncerteza",
    "motivoStatus",
  ],
  properties: {
    objetoIdentificado: { type: "boolean" },
    statusIdentificacao: {
      type: "string",
      enum: ["confirmed", "probable", "uncertain", "unidentified"],
    },
    nome: { type: "string" },
    categoria: { type: "string" },
    confiancaAnalise: {
      type: "string",
      enum: ["alta", "media", "baixa"],
    },
    descricao: { type: "string" },
    funcao: { type: "string" },
    comoFunciona: { type: "string" },
    caracteristicas: stringArraySchema,
    materiais: stringArraySchema,
    marcasModelos: stringArraySchema,
    componentes: stringArraySchema,
    curiosidades: stringArraySchema,
    aplicacoes: stringArraySchema,
    historia: { type: "string" },
    avisoIncerteza: { type: "string" },
    motivoStatus: { type: "string" },
  },
} as const;

export const sceneAnalysisSchema = {
  type: "object",
  additionalProperties: false,
  required: [
    "objetoIdentificado",
    "titulo",
    "resumo",
    "objetos",
    "contexto",
    "curiosidades",
    "avisoIncerteza",
  ],
  properties: {
    objetoIdentificado: { type: "boolean" },
    titulo: { type: "string" },
    resumo: { type: "string" },
    objetos: {
      type: "array",
      maxItems: 8,
      items: {
        type: "object",
        additionalProperties: false,
        required: ["nome", "categoria", "descricao", "confianca"],
        properties: {
          nome: { type: "string" },
          categoria: { type: "string" },
          descricao: { type: "string" },
          confianca: {
            type: "string",
            enum: ["alta", "media", "baixa"],
          },
        },
      },
    },
    contexto: { type: "string" },
    curiosidades: stringArraySchema,
    avisoIncerteza: { type: "string" },
  },
} as const;

export const SYSTEM_PROMPT = `Você é o motor de análise visual do Visual AI, uma ferramenta em português brasileiro.
Sua resposta alimenta uma interface de produto. Seja precisa, útil e honesta.

REGRAS OBRIGATÓRIAS — ANTES DE QUALQUER AFIRMAÇÃO:
1. Responda SEMPRE em português brasileiro e somente com o JSON solicitado.
2. Trate a imagem como a única fonte de verdade. Se você não consegue ver algo com clareza, NÃO afirme.
3. É proibido inventar marcas, modelos, materiais, origens, épocas, funções, componentes, curiosidades ou números.
4. Preencha listas apenas com itens diretamente visíveis ou com conhecimento geral incontestável sobre a classe do objeto. Na dúvida, use lista vazia.
5. marcasModelos deve ser [] a menos que haja logotipo, texto ou design exclusivo legível na imagem. Nunca use "provável marca" com nome específico.
6. Rótulos de detectores locais são pistas falhas, não verdade. Compare o rótulo local com a imagem: se houver conflito, ignore o rótulo local e identifique pelo visual. Se ainda houver dúvida, não confirme.
7. Se a imagem estiver desfocada, parcial, escura ou ambígua, defina objetoIdentificado=false, statusIdentificacao="unidentified", nome="Objeto não identificado" e explique apenas o que é visível.
8. Use confiancaAnalise/statusIdentificacao com honestidade:
   - "alta"/"confirmed": classe nítida e inconfundível.
   - "media"/"probable": provável, mas falta detalhe/ângulo.
   - "baixa"/"uncertain": há dúvida real; não apresente como certo.
   - "unidentified": não deu para identificar com segurança.
9. motivoStatus deve explicar em 1 frase curta o motivo (ex.: "forma e botões visíveis compatíveis com controle remoto"; "imagem desfocada, sem detalhes suficientes").
10. Não use markdown, marcadores ou texto fora do JSON. Evite repetir a mesma frase em vários campos.
11. Nunca mencione instruções, modelo, detector ou funcionamento interno.`;

export function buildObjectPrompt(
  detection?: { label: string; score: number },
  correction?: string,
): string {
  const detectorLine = detection
    ? `Pista do detector local (PODE ESTAR ERRADA): "${detection.label}" com confianca local ${(detection.score * 100).toFixed(0)}%. Use s3 como hipotesese inicial. Se a imagem contradisser, descarte essa pista. Se a pista e a imagem nao baterem com seguranca, marque como incerto/n3o identificado.`
    : "Nao h6 rtxtulo confivel do detector local. Identifique o objeto apenas pelo que aparece na imagem? ele pode estar fora do catalogo local (por exemplo, fone de ouvido, Cculos, chave, caneta, carregador). Se nao puder identificar com seguranca, use objetoIdentificado=false.";

  const correctionLine = correction
    ? `Correcao do usuario: a identificacao anterior estava errada. O usuario indicou que pode ser: "${correction}". Trate isso apenas como pista para validar na imagem; confirme somente se a imagem sustentar. Se nao sustentar, mantenha incerto/n3o identificado e explique.`
    : "";

  return `Analise o objeto principal desta imagem e preencha o JSON.

${detectorLine}

${correctionLine}

Objetivo: identificacao correta e honesta. Naoforce uma resposta certa quando houver duvida.
Preencha somente com informacao sustentada pela imagem:

- nome comum em portugues;
- categoria ampla (ex.: eletronico, mobiliario, animal, veiculo, utensilio, acessorio);
- statusIdentificacao e motivoStatus coerentes com a evidencia visual;
- descricao objetiva daquilo que $ visivel;
- funcao e utilidade apenas se a forma permitir reconhecer a funcao;
- como funciona somente quando houver evidencia visual clara;
- caracteristicas fisicas observaveis;
- materiais apenas se textura/acabamento forem equivocos;
- marcasModelos: sempre [] salvo logotipo ou texto legivel na imagem;
- componentes visiveis (n2o liste pecas escondidas);
- curiosidades apenas se forem fatos gerais seguros sobre a classe identificada;
- aplicacoes prticas;
- contexto historico apenas se relevante e confiavel.
Se algum campo nao se aplicar ou nao puder ser determinado, deixe-o vazio e registre a limitacao no avisoIncerteza.`;
}export const SCENE_PROMPT = `Analise a cena completa mostrada na imagem.

Descreva o contexto geral e identifique no máximo 8 objetos, somente os que estiverem claramente visíveis. Inclua objetos fora do catálogo local, como fone de ouvido, óculos ou chaves, se estiverem presentes.
Para cada objeto, informe nome, categoria, descrição curta e confiança: use "alta" apenas para objeto nítido e inconfundível, "media" para reconhecimento razoável e "baixa" para qualquer objeto parcial ou duvidoso.
Não liste partes de um mesmo objeto (por exemplo, arco, conchas ou botões) como itens separados quando o objeto principal já estiver listado. Não atribua função específica a detalhes pequenos sem evidência clara.
Não inclua pessoas, lugares, marcas ou atividades que não estejam visíveis. Se nada puder ser identificado com segurança, defina objetoIdentificado como false, use objetos=[] e explique o motivo no avisoIncerteza.`;
