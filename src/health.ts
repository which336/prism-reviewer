import { config, hasGitHubAppConfig, hasModelProviderConfig } from "./config.js";
import { qdrantHealth } from "./rag/qdrant.js";

// /readyz 的返回结构。它不只是判断进程活着，而是判断生产依赖是否准备好。
export interface ReadinessReport {
  ok: boolean;
  checks: {
    githubApp: boolean;
    modelProvider: boolean;
    qdrant: boolean | "not_required";
  };
}

export async function readinessReport(): Promise<ReadinessReport> {
  const githubApp = hasGitHubAppConfig();
  const modelProvider = hasModelProviderConfig();
  // Qdrant 是可选增强能力；只有 REQUIRE_QDRANT=true 时才把它作为上线硬条件。
  const qdrant = config.REQUIRE_QDRANT ? await qdrantHealth() : "not_required";

  return {
    ok:
      (!config.REQUIRE_GITHUB_APP || githubApp) &&
      (!config.REQUIRE_MODEL_PROVIDER || modelProvider) &&
      (qdrant === true || qdrant === "not_required"),
    checks: {
      githubApp,
      modelProvider,
      qdrant,
    },
  };
}
