// The names people see for the ids the server counts with (usage and limits). An unknown id is shown as it is.
export const AI_NAMES = {
  groq: "GPT-OSS 120B",
  qwen4: "Qwen4 35B",
  "kimi-k3": "Kimi K3.1 Pro",
  openrouter: "Llama 3.1 8B",
  "qwen-flash": "Qwen Flash",
  "groq-qwen": "Qwen at Groq",
  gemini: "Gemini",
  "flux-klein": "FLUX.2 klein",
  "flux-flex": "FLUX.2 flex",
  tavily: "Tavily",
};
export const aiName = (id) => AI_NAMES[id] || id;
export const requests = (n) => `${n.toLocaleString()} request${n === 1 ? "" : "s"}`;
