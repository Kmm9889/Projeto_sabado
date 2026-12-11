// URL da API em tempo de execução (sem precisar recompilar).
// Deixe vazio para descoberta automática:
//   1) mesma origem (quando o Express serve o dist em produção);
//   2) http://127.0.0.1:8787 (quando o Live Server serve o dist e o Node roda a API).
// Se o backend estiver em outro endereço, defina explicitamente:
// window.__VISUAL_AI_API_URL__ = "http://127.0.0.1:8787";
window.__VISUAL_AI_API_URL__ = "";
