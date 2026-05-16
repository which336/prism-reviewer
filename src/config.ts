import { config as loadDotenv } from "dotenv";
import { z } from "zod";

// 这个文件集中管理所有环境变量。
// 好处是：启动时就能发现配置错误，而不是等到请求进来才报错。
if (process.env.NODE_ENV !== "test") {
  loadDotenv();
}

// .env 里的值都是字符串，这里把 "true"、"false" 这类文本转成真正的布尔值。
const envBoolean = z.preprocess((value) => {
  if (typeof value !== "string") return value;
  if (["true", "1", "yes", "on"].includes(value.toLowerCase())) return true;
  if (["false", "0", "no", "off"].includes(value.toLowerCase())) return false;
  return value;
}, z.boolean());

const optionalUrl = z.preprocess(
  (value) => (value === "" ? undefined : value),
  z.string().url().optional(),
);

// zod schema 就是配置表：每个字段的类型、默认值、是否必填都在这里定义。
const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(8080),
  PUBLIC_BASE_URL: z.string().url().default("http://localhost:8080"),
  ADMIN_TOKEN: z.string().optional(),
  ALLOW_LOCAL_REVIEW: envBoolean.default(true),
  REVIEW_CONCURRENCY: z.coerce.number().int().positive().default(2),
  REQUIRE_GITHUB_APP: envBoolean.default(false),
  REQUIRE_MODEL_PROVIDER: envBoolean.default(false),
  REQUIRE_QDRANT: envBoolean.default(false),

  GITHUB_APP_ID: z.string().optional(),
  GITHUB_PRIVATE_KEY: z.string().optional(),
  GITHUB_WEBHOOK_SECRET: z.string().optional(),

  DEFAULT_FAST_MODEL: z.string().default("deepseek-chat"),
  DEFAULT_DEEP_MODEL: z.string().default("claude-sonnet-4-5"),
  DEFAULT_EMBED_MODEL: z.string().default("text-embedding-v3"),
  EMBEDDING_PROVIDER: z.enum(["hash", "qwen"]).default("hash"),
  EMBEDDING_DIMENSIONS: z.coerce.number().int().positive().default(1024),

  DEEPSEEK_API_KEY: z.string().optional(),
  DEEPSEEK_BASE_URL: z.string().url().default("https://api.deepseek.com"),

  QWEN_API_KEY: z.string().optional(),
  QWEN_BASE_URL: z
    .string()
    .url()
    .default("https://dashscope.aliyuncs.com/compatible-mode/v1"),

  ANTHROPIC_API_KEY: z.string().optional(),

  QDRANT_URL: z.string().url().default("http://localhost:6333"),
  QDRANT_API_KEY: z.string().optional(),
  QDRANT_COLLECTION: z.string().default("code_review_context"),
  QDRANT_SEARCH_LIMIT: z.coerce.number().int().positive().default(12),
  BGE_RERANK_URL: optionalUrl,
});

export const config = envSchema.parse(process.env);

// GitHub App 私钥在 .env 里通常写成单行的 \n，这里还原成真正换行。
export function normalizePrivateKey(value?: string): string | undefined {
  return value?.replace(/\\n/g, "\n");
}

export function hasGitHubAppConfig(): boolean {
  return Boolean(
    config.GITHUB_APP_ID &&
      config.GITHUB_PRIVATE_KEY &&
      config.GITHUB_WEBHOOK_SECRET,
  );
}

// 生产环境至少要有一个模型供应商 Key，Review 才能调用真实模型。
export function hasModelProviderConfig(): boolean {
  return Boolean(
    config.DEEPSEEK_API_KEY || config.QWEN_API_KEY || config.ANTHROPIC_API_KEY,
  );
}
