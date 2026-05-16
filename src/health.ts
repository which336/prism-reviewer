import { config, hasGitHubAppConfig, hasModelProviderConfig } from "./config.js";
import { qdrantHealth } from "./rag/qdrant.js";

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
