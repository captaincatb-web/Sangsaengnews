// Vercel Edge Function에서 Cloudflare Worker 코드(src/index.js)를 그대로 쓰기 위한 얇은 변환층.
// 키는 Vercel 프로젝트 환경변수에만 둔다(저장소·사이트에 넣지 않음).
import worker from "../src/index.js";

const KEYS = ["GROQ_API_KEY", "GROQ_MODEL", "GEMINI_API_KEY", "GEMINI_MODEL", "NVIDIA_NIM_API_KEY", "NIM_MODEL",
  "OPENROUTER_API_KEY", "OPENROUTER_MODEL", "OPENAI_API_KEY", "OPENAI_MODEL", "LLM_ORDER", "LLM_PROVIDERS", "ALLOWED_ORIGINS"];
const env = () => Object.fromEntries(KEYS.map((k) => [k, process.env[k]]).filter(([, v]) => v));

export function relay(path) {
  return async (req) => {
    const u = new URL(req.url); u.pathname = path;
    const h = new Headers(req.headers);
    h.set("CF-Connecting-IP", (req.headers.get("x-forwarded-for") || "unknown").split(",")[0].trim());
    const init = { method: req.method, headers: h };
    if (req.method === "POST") init.body = await req.text();
    return worker.fetch(new Request(u, init), env());
  };
}
