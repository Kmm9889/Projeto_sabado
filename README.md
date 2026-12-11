# Instituto Café Solidário — aplicação integrada

Repositório único que reúne o portal **Instituto IA** e os projetos **ArquiDesign**
e **ArquiBuild**, com navegação integrada e inicialização por um único comando.

```bash
npm run dev
```

O comando instala as dependências que faltarem na primeira execução, sobe todos os
serviços e abre o portal no navegador.

## Serviços e portas

| Projeto | Pasta | Stack | URL no ambiente local |
|---|---|---|---|
| Instituto IA (portal) | `apps/instituto-ia` | HTML/CSS/JS + Node/Express + Groq | http://localhost:3000 |
| ArquiDesign | `apps/arqui-design` | React + Vite + MediaPipe/Three.js + FastAPI (opcional) | http://localhost:5173 |
| ArquiBuild (web) | `apps/arqui-build/web` | Vite + Three.js + MediaPipe | http://localhost:5174 |
| API compartilhada | `scripts/shared-api.mjs` | Node (ponte ArquiDesign → Supabase → ArquiBuild) | http://localhost:3001 |
| ArquiBuild (desktop) | `apps/arqui-build` | Python + Pygame + OpenCV + MediaPipe | janela nativa |
| Vision IA | `apps/vision-ia` | — (código ainda não existe) | — |

O portal é a página inicial. Os cartões **ArquiDesign** e **ArquiBuild** abrem os
projetos; cada projeto tem um link **"Instituto IA"** para voltar ao portal.

## Estrutura do repositório

```
.
├── apps/
│   ├── instituto-ia/
│   │   ├── site/       # frontend original do JARVIS (HTML/CSS/JS)
│   │   └── backend/    # API do JARVIS (Express + Groq)
│   ├── arqui-design/   # HANDVERSE (React/Vite + backend FastAPI)
│   ├── arqui-build/
│   │   ├── web/        # TELECINESE Workbench 3D (Vite/Three)
│   │   └── src/        # TELECINESE desktop (Python/Pygame)
│   └── vision-ia/      # reservado (README)
├── scripts/            # orquestração e utilidades
├── _archive/           # cópias antigas/duplicadas preservadas
├── .env.example
└── package.json
```

## Configuração da IA do portal

O assistente do portal usa a API da Groq. As credenciais ficam somente em `.env`
na raiz (ignorado pelo git):

```env
GROQ_API_KEY=sua_chave_aqui
OPENAI_BASE_URL=https://api.groq.com/openai/v1
OPENAI_MODEL=qwen/qwen3.8-27b
PORT=3000
```

> **Segurança:** existia uma chave exposta em `readme API` (arquivo versionado).
> Ela foi copiada para o `.env` local e removida do arquivo. **Gere uma chave nova
> no painel da Groq e substitua no `.env`.**
> Nunca comite o `.env`.

Sem chave, o portal abre normalmente, mas o chat responde com aviso de configuração
ausente.

## Formas compartilhadas: ArquiDesign → ArquiBuild

O ArquiDesign cria as formas (por mouse ou gestos) e o ArquiBuild as reconstrói na
cena 3D. Os dois usam **o mesmo projeto Supabase** e a mesma tabela `creations`.
O navegador nunca fala com o Supabase diretamente: as chamadas passam pela API
interna em `:3001`, que guarda a chave secreta apenas no servidor.

Configuração única do banco (executa `supabase/migrations/001_shared_creations.sql`,
idempotente, sem apagar dados):

```bash
npm run setup:supabase
```

Variáveis no `.env` da raiz (nunca comitar):

```env
SUPABASE_URL=https://ckwgkqaxngxqwbvipbsg.supabase.co
SUPABASE_PUBLISHABLE_KEY=...
SUPABASE_SECRET_KEY=...
SUPABASE_FORMS_TABLE=creations
SUPABASE_DB_PASSWORD=...   # usada só por npm run setup:supabase
```

Fluxo:

1. No **ArquiDesign**, crie/estrude uma forma e clique em **Enviar formas ao ArquiBuild**
   (ou em **Salvar criação**).
2. A API em `:3001` grava a geometria em `public.creations` usando a chave secreta.
3. O **ArquiBuild** consulta `/shared/forms` a cada 4 s, lista as formas na categoria
   **ArquiDesign** e as reconstrói (primitivas e extrusões) ao inserir na cena.

Sem `SUPABASE_SECRET_KEY`, a API usa o fallback local `.data/forms.json` (ignorado
pelo git) para desenvolvimento. A tabela tem RLS habilitado: leitura pública apenas
para SELECT; INSERT/UPDATE/DELETE ficam restritos ao backend com `service_role`.

## Backend Python do ArquiDesign (opcional)

O frontend detecta as mãos no navegador (MediaPipe). O FastAPI em `:8000` é o
fallback de processamento de frames. Para habilitá-lo:

```bash
npm run setup:python
```

O `npm run dev` inicia a API automaticamente quando o ambiente estiver pronto.
Sem os modelos `.onnx` em `apps/arqui-design/backend/models/`, o backend responde
sem detecção no servidor — o que não impede o uso do frontend.

## ArquiBuild desktop (opcional)

A versão web é a usada na navegação. A versão desktop em Python fica preservada:

```bash
npm run dev:arqui-build-desktop
```

Requer `pygame`, `opencv-python`, `mediapipe` e `numpy` em um Python 3.10–3.12.

## Comandos

| Comando | Função |
|---|---|
| `npm run dev` | Sobe portal + ArquiDesign + ArquiBuild |
| `npm run setup` | Apenas instala as dependências Node |
| `npm run dev:portal` | Sobe somente o portal |
| `npm run dev:arqui-design` | Sobe somente o ArquiDesign |
| `npm run dev:arqui-build` | Sobe somente o ArquiBuild web |
| `npm run setup:python` | Cria `.venv` e instala o backend Python |
| `npm run setup:supabase` | Aplica a migração da tabela compartilhada `creations` |
| `npm run dev:arqui-build-desktop` | Abre o TELECINESE desktop |

## O que mudou para integrar

- Pastas renomeadas/organizadas por projeto em `apps/`.
- `package.json` e `scripts/dev.mjs` na raiz para o `npm run dev`.
- Cartões do portal apontando para os projetos (nomes, descrições e URLs).
- Link de retorno ao portal dentro do ArquiDesign e do ArquiBuild.
- Desenho por gestos do ArquiDesign ligado ao canvas (pinça inicia/continua/finaliza
  o traço, com cursor na tela).
- API compartilhada em `:3001` e tabela `creations` no Supabase: o ArquiDesign
  publica as formas e o ArquiBuild as lista e reconstrói automaticamente.
- Backend do portal ajustado para a nova estrutura e para ler o `.env` da raiz.
- `.gitignore` corrigido (tinha marcadores de conflito de merge).
- Duplicatas preservadas em `_archive/`, sem exclusão de código.

Os layouts, estilos, funcionalidades e lógicas internas de cada projeto foram
mantidos.
