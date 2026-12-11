# Visual AI

Reconhecimento de objetos em tempo real com câmera, detecção **local** (MediaPipe Tasks Vision + EfficientDet-Lite0) e descrições detalhadas por um modelo de visão acessado **somente pelo servidor**.

A interface é em português brasileiro, responsiva (painel lateral no desktop e bottom sheet no celular), com histórico privado no IndexedDB.

## Identidade visual

O projeto segue a identidade oficial **Black & Electric Blue**: preto predominante, azul escuro nas superfícies, azul elétrico nos destaques, azul brilhante nos efeitos e branco gelo nos textos.

| Função | Cor | Variável |
|---|---|---|
| Fundo principal | `#05070D` | `--color-background` |
| Painéis e superfícies | `#111827` | `--color-surface` |
| Destaques e interações | `#005BFF` | `--color-primary` |
| Efeitos, bordas e animações | `#00A8FF` | `--color-secondary` |
| Textos e ícones | `#EAF4FF` | `--color-text` |

As mesmas cores são usadas nas caixas da câmera, nos SVG e na configuração do Tailwind. Não há paletas aleatórias.

## Arquitetura

```
Navegador                         Node/Express
─────────                         ────────────
câmera/arquivo → MediaPipe → caixas + rótulos COCO
                       ↓ (somente quando você escolhe uma imagem)
                 POST /api/analyze ──────────→ validação → provedor de IA
                       ← JSON estruturado ←───  (chave fica no servidor)
histórico → IndexedDB (imagens e resumos nunca saem do dispositivo)
```

- **Detecção local:** EfficientDet-Lite0, 80 classes COCO, GPU com fallback para CPU. Nenhum frame de vídeo é enviado para a rede.
- **Análise com IA:** apenas a imagem recortada/capturada escolhida pelo usuário é comprimida e enviada ao backend, que a repassa a um provedor compatível com a API de Chat Completions da OpenAI.
- **Histórico:** até 40 registros no IndexedDB, com imagem, nome, categoria, data e resumo.

## Requisitos

- Node.js 20.19+ e npm
- Navegador com `getUserMedia` (Chrome, Edge, Firefox ou Safari recente)
- Câmera ou uma imagem JPG/PNG/WebP para testar sem permissão de câmera

## Instalação

```bash
cd richard
npm install
npm run setup     # baixa WASM do MediaPipe e o modelo .tflite (se ainda não existirem)
```

O `postinstall` já executa o `setup`. Os arquivos baixados ficam em `public/mediapipe/wasm` e `public/models`.

## Configuração da IA

Copie o exemplo e edite `.env` na raiz de `richard`:

```bash
cp .env.example .env
```

### OpenAI

```env
OPENAI_API_KEY=sk-...
OPENAI_MODEL=gpt-4o-mini
```

### Groq (provedor compatível, com modelo de visão)

```env
OPENAI_API_KEY=gsk_...
OPENAI_BASE_URL=https://api.groq.com/openai/v1
OPENAI_MODEL=qwen/qwen3.8-27b
```

Outras variáveis:

| Variável | Padrão | Finalidade |
|---|---|---|
| `PORT` | `8787` | Porta do backend |
| `HOST` | `127.0.0.1` | Interface de escuta |
| `ALLOWED_ORIGINS` | vazio | Origens extras autorizadas (separadas por vírgula) |
| `API_PROXY_TARGET` | `http://127.0.0.1:8787` | Destino do proxy `/api` na Vite |
| `VITE_API_URL` | vazio | URL pública da API em builds separados |

A chave **nunca** vai para o bundle frontend. `GET /api/health` informa apenas se a IA está configurada, o provedor e o modelo.

Neste ambiente o `.env` já veio configurado para Groq com `qwen/qwen3.8-27b`, modelo com suporte a imagens e JSON estruturado. Ele está protegido pelo `.gitignore`.

## Executar

### Desenvolvimento

```bash
npm run dev
```

- Frontend: http://localhost:5173
- API: http://127.0.0.1:8787/api

O Vite encaminha `/api` ao backend automaticamente.

Para testar a câmera a partir de outro dispositivo na rede, use HTTPS:

```bash
npm run dev:https
```

Navegadores exigem **localhost ou HTTPS** para `getUserMedia`. Certificados autoassinados podem exigir confirmação manual no dispositivo.

### Produção

```bash
npm run build
npm start
```

O Express serve o `dist/` e a API em uma única porta (padrão http://127.0.0.1:8787). Para expor publicamente, use HTTPS por meio de um proxy reverso.

### Live Server (VS Code) + backend Node

1. Rode `npm run build` uma vez.
2. No VS Code, clique com o botão direito em `dist/index.html` → **Open with Live Server**. Se abrir a pasta pai, use `http://127.0.0.1:5500/richard/dist/` (o build usa caminhos relativos).
3. Em outro terminal, rode `npm start` (ou `npm run server:dev`).

A interface descobre a API automaticamente: tenta a mesma origem e, se não houver backend lá, usa `http://127.0.0.1:8787`. Não é preciso editar `config.js`. Para um backend em outro endereço, defina `window.__VISUAL_AI_API_URL__` em `dist/config.js`.

Sem o backend Node, apenas a detecção local funciona — a chave da IA nunca fica no navegador.

## Como usar

1. Clique em **Ativar câmera** e permita o acesso (ou envie uma imagem JPG/PNG/WebP).
2. Aponte para um objeto. As caixas aparecem com uma animação curta de entrada e acompanham o objeto suavemente.
3. Toque em uma detecção (ou no seu rótulo). O app faz o “print” do objeto e executa uma transição de obturador/scan antes de revelar o resultado.
4. A tela grande em paisagem mostra o print ampliado à esquerda e as informações à direita. Enquanto a IA responde, um laser varre a imagem, marca pontos de forma/textura/contexto e a coluna direita monta a leitura em letras grandes com etapas animadas. Com **analisar automaticamente** ativado, as camadas são preenchidas sozinhas; senão, clique em **Revelar com IA**.
5. Para objetos fora do catálogo local — **fone de ouvido**, óculos, chaves, caneta, carregador — use **Identificar outro objeto com IA**. O print inteiro é enviado ao modelo sem rótulo de detector, evitando que uma classe errada influencie a resposta.
6. Use **Analisar cena** ou **Capturar print** para aplicar a mesma revelação à imagem inteira.
7. Na tela grande é possível copiar o texto, baixar o print, cancelar a análise ou concluir e voltar ao estúdio.
8. Acesse **Histórico** para reabrir, baixar ou excluir análises salvas.

Configurações disponíveis: limiar de confiança, exibição das caixas, análise automática e salvamento no histórico.

### Edit integrado à análise

Não há mais botões separados de “edit”: a linguagem cinematográfica acontece dentro da própria revelação.

- **Na esquerda**, o print capturado recebe varredura a laser, halo, coluna de leitura, alvos de `FORMA`, `TEXTURA` e `CONTEXTO` e um HUD com o título real da análise.
- **Na direita**, durante o processamento, as palavras **LENDO / CADA / DETALHE** entram em stagger com blur e glitch, seguidas de três etapas com barras de progresso animadas.
- Quando a IA responde, o texto real volta com entrada desfocada; o primeiro bloco ganha tipografia ampliada e os demais acendem em sequência no ritmo dos beats.

Tudo usa `transform` e `opacity`, sem áudio e sem bibliotecas de animação. `prefers-reduced-motion` congela os efeitos e mantém as informações legíveis. No celular, o print e o painel se empilham sem transformar o resultado em feed vertical.

Os efeitos ficam em `src/components/RevealScreen.tsx` e `src/components/RevealScreen.css`.

## Limitações

- O detector local reconhece somente as **80 classes COCO** (pessoa, cadeira, caneca, celular, cachorro etc.). **Fone de ouvido não pertence a esse conjunto**, por isso não recebe caixa: use **Identificar outro objeto com IA** ou **Analisar cena**. Não há classifier local adicional porque os modelos leves disponíveis também não incluem “fone” entre as classes.
- A porcentagem mostrada é uma **confiança estimada** da detecção local, nunca uma medida exata: ela é limitada a 99% e vem acompanhada do símbolo “≈”. A classe “pessoa” exige um limiar maior para reduzir falsos positivos; as demais usam um limiar mais sensível.
- O rótulo do detector é apenas uma pista falha para o modelo de visão: ele pode estar errado. A IA é instruída a ignorar a pista quando a imagem contradiz o rótulo, a não inventar marcas/materiais/fatos e a marcar `objetoIdentificado: false` quando não há evidência visual suficiente.
- A análise depende de chave, plano e limites do provedor de IA. Sem chave, a detecção local continua funcionando e a interface sinaliza que a descrição está indisponível.
- Limites do backend: imagens até 5 MB decodificadas, JPG/PNG/WebP validados por assinatura de arquivo, 24 análises por 10 minutos por IP e timeout de 65 s por chamada ao provedor.
- Não há upload contínuo de frames: cada chamada de IA exige uma ação explícita do usuário.
- Resultados são informativos, não adequados para decisões críticas (médicas, legais ou de segurança).

## Verificações

```bash
npm run typecheck
npm run build
curl http://127.0.0.1:8787/api/health
```

Erros da API seguem o formato `{ "error": { "code": "...", "message": "..." } }`, com mensagens em português. Possíveis códigos: `INVALID_IMAGE`, `AI_NOT_CONFIGURED`, `AI_AUTH_ERROR`, `AI_UPSTREAM_RATE_LIMIT`, `AI_TIMEOUT`, `RATE_LIMITED` e outros.

## Privacidade

- Vídeo da câmera: processado apenas no navegador.
- Imagem enviada para IA: somente quando você clica em analisar; trafega até o seu próprio backend e dali ao provedor configurado.
- Histórico: IndexedDB local, apagável pelo botão **Limpar tudo** ou pelos dados do site no navegador.
- A chave da API existe exclusivamente no ambiente do servidor.
