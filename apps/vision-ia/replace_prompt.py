import pathlib
import re

p = pathlib.Path("server/schemas/analysisSchemas.ts")
s = p.read_text(encoding="utf-8")

old_start = "export function buildObjectPrompt(detection?: { label: string; score: number }): string {"

idx = s.find(old_start)
if idx < 0:
    print("old_start not found")
    exit(1)

scene_idx = s.find("export const SCENE_PROMPT", idx)
if scene_idx < 0:
    print("SCENE_PROMPT not found after buildObjectPrompt")
    exit(1)

# Extract the function block and the SCENE_PROMPT that follows
func_block = s[idx:scene_idx]

# Now replace the function with new version that includes correction
new_func = '''export function buildObjectPrompt(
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
}'''

# Actually replace in the full string
# We need to find exact text to replace
old_text = s[idx:scene_idx]
new_text = new_func

if old_text not in s:
    print("old_text not found in full string")
    exit(1)

s = s.replace(old_text, new_text)
p.write_text(s, encoding="utf-8")
print("OK - replacement done")
