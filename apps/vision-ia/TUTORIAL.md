# Tutorial rápido — Visual AI

A interface usa a identidade oficial **Black & Electric Blue**: fundo `#05070D`, painéis `#111827`, destaques `#005BFF`, efeitos `#00A8FF` e textos `#EAF4FF`.

## Jeito mais fácil (recomendado)

1. Abra o Explorador de Arquivos e vá até:

   ```text
   C:\Users\Meu computador\Desktop\projeto ics\richard
   ```

2. Dê **duplo clique** em **`RODAR.bat`**.

3. Aguarde alguns segundos. O navegador abrirá automaticamente em:

   ```text
   http://localhost:5180
   ```

4. Para parar, feche a janela preta chamada **Visual AI** ou pressione **Ctrl+C** nela.

> O `RODAR.bat` instala as dependências na primeira vez, inicia a API e a interface e abre o navegador. Não precisa digitar comando nenhum.

---

## Usar somente o Live Server (sem Node o tempo todo)

Dá, mas **apenas para a detecção local** (câmera + caixas MediaPipe). A análise com IA exige o backend porque a chave da Groq não pode ficar no navegador.

1. Rode `npm run build` **uma vez**.
2. No VS Code, clique com o botão direito em `dist/index.html` → **Open with Live Server**. Se o Live Server abrir a pasta pai, acesse `http://127.0.0.1:5500/richard/dist/` (os caminhos do build são relativos e funcionam em qualquer subpasta).
3. Use câmera, upload e detecção normalmente.

Se quiser IA também, mantendo o Live Server:

1. Inicie o backend separadamente em outro terminal:

   ```powershell
   cd "C:\Users\Meu computador\Desktop\projeto ics\richard"
   npm start
   ```

2. Recarregue a página do Live Server. A interface encontra a API automaticamente em `http://127.0.0.1:8787` — **não precisa editar nada**.

> Se você hospedar o backend em outro endereço, aí sim edite `richard/dist/config.js`:
>
> ```js
> window.__VISUAL_AI_API_URL__ = "http://127.0.0.1:8787";
> ```
>
> Não precisa reconstruir depois de editar esse arquivo.

---

## 1. Abrir o terminal na pasta do projeto

No PowerShell:

```powershell
cd "C:\Users\Meu computador\Desktop\projeto ics\richard"
```

## 2. Instalar dependências (primeira vez)

```powershell
npm install
```

O comando `postinstall` baixa automaticamente o WASM do MediaPipe e o modelo `efficientdet_lite0.tflite`.

Se precisar baixar novamente:

```powershell
npm run setup
```

## 3. Conferir a chave da IA

O arquivo `.env` já está configurado neste computador para o provedor Groq. Para conferir sem mostrar a chave:

```powershell
Get-Content .env | Select-String "OPENAI_BASE_URL|OPENAI_MODEL|PORT"
```

Saída esperada:

```text
OPENAI_BASE_URL=https://api.groq.com/openai/v1
OPENAI_MODEL=qwen/qwen3.8-27b
PORT=8787
```

Se você recriar o arquivo, copie o exemplo e preencha sua chave:

```powershell
Copy-Item .env.example .env
notepad .env
```

## 4. Rodar o projeto (modo recomendado)

```powershell
npm run dev
```

Deixe essa janela aberta. Você verá algo como:

```text
VITE v8.3.8  ready  http://localhost:5173/
▸ Visual AI — servidor iniciado
▸ API: http://127.0.0.1:8787/api
```

Abra no navegador:

```text
http://localhost:5173
```

## 5. Usar a aplicação

1. Clique em **Ativar câmera** e permita o acesso quando o navegador perguntar.
2. Aponte a câmera para um objeto (caneca, cadeira, celular, teclado...). As caixas azul elétrico aparecem com uma animação suave.
3. Clique em um rótulo ou na caixa ao redor do objeto.
4. O app tira um **print** do objeto, faz a transição de obturador/scan e abre uma **tela grande em paisagem**, com estilo de editor de vídeo.
5. Nessa tela, o print fica em destaque à esquerda e as informações aparecem em camadas à direita: o título entra com efeito de edição/glitch, uma linha do tempo percorre o quadro e cada camada acende no seu “beat”. Se a análise automática estiver ligada, elas já carregam; senão, clique em **Revelar com IA**.
6. **Não viu caixa para um fone de ouvido?** Isso é esperado: o detector local cobre 80 classes COCO e “fone” não está entre elas. Clique em **Identificar outro objeto com IA** no painel — a imagem inteira é analisada sem pista de detector e o modelo reconhece o fone pelo que aparece no print.
7. Para descrever a imagem inteira, clique em **Analisar cena**. Para apenas registrar o quadro, clique em **Capturar print**.
8. Sem câmera: clique em **Usar imagem** e envie um JPG/PNG/WebP.
9. Acesse o ícone **Histórico** no topo para reabrir ou excluir análises salvas.

> A porcentagem ao lado das detecções é uma estimativa do detector local, não uma medição exata: aparece como `≈ 99%` no máximo. A classe “pessoa” passa por um filtro mais rigoroso para evitar falsos positivos.

> A tela de revelação não é um feed vertical: ela aproveita a largura no desktop e reorganiza os painéis no celular para manter a leitura confortável. Movimentos são desativados quando o sistema pede “reduzir animações”.

### Edit durante a análise

- Ao clicar em **Revelar com IA** (ou quando a análise automática dispara), o print à esquerda passa por uma varredura a laser com alvos de `FORMA`, `TEXTURA` e `CONTEXTO`.
- À direita, as palavras **LENDO / CADA / DETALHE** aparecem em sequência, acompanhadas das etapas “Varredura da imagem”, “Identificação de padrões” e “Montagem das informações”.
- Assim que a IA responde, as informações reais entram em camadas: o primeiro bloco aparece em destaque com letras maiores e os seguintes acendem um por um.
- Não existe mais um botão de “edit” separado — o efeito faz parte do fluxo de análise. Use **Cancelar** para interromper a requisição.

## 6. Testar sem interface (API)

Em outro terminal:

```powershell
Invoke-RestMethod http://127.0.0.1:8787/api/health
```

Resposta esperada: `configured = True`, `provider = groq`, `model = qwen/qwen3.8-27b`.

## 7. Rodar a versão de produção

```powershell
npm run build
npm start
```

Abra:

```text
http://127.0.0.1:8787
```

Nesse modo, o mesmo servidor entrega a interface e a API.

## 8. Parar o servidor

Na janela do terminal, pressione:

```text
Ctrl + C
```

## 9. Testar no celular na mesma rede

A câmera exige HTTPS (exceto em `localhost`). Use:

```powershell
npm run dev:https
```

Abra o endereço `https://<IP-do-PC>:5173` no celular e aceite o certificado autoassinado quando o navegador avisar.

## Problemas comuns

| Sintoma | Solução |
|---|---|
| `EADDRINUSE` | Outra aplicação está na porta 5173 ou 8787. Feche-a ou defina `PORT=8788` no `.env`. |
| Câmera não ativa | Use `localhost` ou HTTPS; verifique a permissão do site no navegador. |
| IA diz "não configurada" | Confira `OPENAI_API_KEY` no `.env` e reinicie `npm run dev`. |
| Erro de cota/limite da Groq | Aguarde alguns minutos; o plano gratuito tem limite de requisições. |
| Página em branco | Rode `npm run build`; verifique o console do navegador (F12). |
| Detecção não aparece | Use boa iluminação e aumente o tempo de exposição; objetos fora das 80 classes COCO não recebem caixa. |

## Comandos úteis

```powershell
npm run typecheck   # verifica tipos do frontend e do servidor
npm run build       # gera a pasta dist/
npm run dev:web     # somente frontend (usa API já em execução)
npm run server:dev  # somente API com recarregamento automático
```

## Erro `ENOENT` ao rodar `npm run build`

Se aparecer:

```text
npm error code ENOENT
npm error path C:\Users\Meu computador\Desktop\projeto ics\package.json
```

você está na pasta pai, sem o `package.json`. Entre na pasta `richard` primeiro:

```powershell
cd "C:\Users\Meu computador\Desktop\projeto ics\richard"
npm run build
```

Para usar o Live Server, abra a pasta `dist`:

```text
C:\Users\Meu computador\Desktop\projeto ics\richard\dist
```

Outra opção é simplesmente dar duplo clique em:

```text
C:\Users\Meu computador\Desktop\projeto ics\richard\RODAR.bat
```
