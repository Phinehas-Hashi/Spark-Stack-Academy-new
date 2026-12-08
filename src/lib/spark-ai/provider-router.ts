import "server-only";

export type SparkAIProviderName = "groq" | "cloudflare" | "vercel";
export type SparkAIProviderResult = { response: Response; provider: SparkAIProviderName; model: string; };
type ProviderConfig = { provider: SparkAIProviderName; url: string; key: string; model: string; };

function getProviderConfigs(message: string, vercelToken: string | null): ProviderConfig[] {
  const complexRequest = message.length > 700 || /\b(analy[sz]e|forecast|strategy|strategic|compare|diagnos|architecture|financial model|business plan|multi.step|evaluate)\b/i.test(message);
  const configs: ProviderConfig[] = [];
  if (process.env.GROQ_API_KEY) configs.push({ provider: "groq", url: "https://api.groq.com/openai/v1/chat/completions", key: process.env.GROQ_API_KEY, model: process.env.SPARK_AI_GROQ_MODEL || "openai/gpt-oss-20b" });
  if (process.env.CLOUDFLARE_ACCOUNT_ID && process.env.CLOUDFLARE_API_TOKEN && process.env.SPARK_AI_CLOUDFLARE_MODEL) {
    configs.push({ provider: "cloudflare", url: "https://api.cloudflare.com/client/v4/accounts/" + process.env.CLOUDFLARE_ACCOUNT_ID + "/ai/v1/chat/completions", key: process.env.CLOUDFLARE_API_TOKEN, model: process.env.SPARK_AI_CLOUDFLARE_MODEL });
  }
  if (vercelToken) configs.push({ provider: "vercel", url: "https://ai-gateway.vercel.sh/v1/chat/completions", key: vercelToken, model: complexRequest ? process.env.SPARK_AI_REASONING_MODEL || process.env.AI_GATEWAY_REASONING_MODEL || process.env.SPARK_AI_FAST_MODEL || process.env.AI_GATEWAY_MODEL || "alibaba/qwen3.5-flash" : process.env.SPARK_AI_FAST_MODEL || process.env.AI_GATEWAY_MODEL || "alibaba/qwen3.5-flash" });
  return configs;
}

function safeErrorCode(body: string): string | null {
  try { const parsed = JSON.parse(body) as { error?: { code?: unknown; type?: unknown }; code?: unknown }; const value = parsed.error?.code ?? parsed.error?.type ?? parsed.code; return typeof value === "string" ? value.slice(0, 100) : null; } catch { return null; }
}

export async function requestSparkAICompletion(input: { message: string; messages: Array<{ role: string; content: string }>; maxTokens: number; temperature: number; signal: AbortSignal; vercelToken: string | null; }): Promise<SparkAIProviderResult> {
  const configs = getProviderConfigs(input.message, input.vercelToken);
  if (!configs.length) throw new Error("SPARK_AI_NO_PROVIDER_CONFIGURED");
  const failures: Array<{ provider: SparkAIProviderName; status: number | null; code: string | null }> = [];
  for (const config of configs) {
    try {
      const response = await fetch(config.url, { method: "POST", cache: "no-store", headers: { Authorization: "Bearer " + config.key, "Content-Type": "application/json" }, body: JSON.stringify({ model: config.model, messages: input.messages, max_tokens: input.maxTokens, temperature: input.temperature, stream: true }), signal: input.signal });
      if (response.ok && response.body) return { response, provider: config.provider, model: config.model };
      const body = await response.text().catch(() => "");
      failures.push({ provider: config.provider, status: response.status, code: safeErrorCode(body) });
    } catch { failures.push({ provider: config.provider, status: null, code: "network_error" }); }
  }
  const error = new Error("SPARK_AI_ALL_PROVIDERS_FAILED");
  Object.assign(error, { failures });
  throw error;
}
