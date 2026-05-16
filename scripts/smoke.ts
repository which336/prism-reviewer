const baseUrl = process.env.PUBLIC_BASE_URL ?? "http://localhost:8080";

// Smoke test 用来检查部署后的服务是否真的可用。
// 它先检查健康状态，再尝试跑一次本地 Review。
const health = await fetch(`${baseUrl}/healthz`).then((response) => response.json());
if (!health.ok) {
  throw new Error(`healthz failed: ${JSON.stringify(health)}`);
}

const readyResponse = await fetch(`${baseUrl}/readyz`);
const ready = await readyResponse.json();
if (!readyResponse.ok) {
  throw new Error(`readyz failed: ${JSON.stringify(ready)}`);
}

const headers: Record<string, string> = { "content-type": "application/json" };
if (process.env.ADMIN_TOKEN) {
  // 生产环境如果配置了 ADMIN_TOKEN，本地 Review 调试接口需要 Bearer Token。
  headers.authorization = `Bearer ${process.env.ADMIN_TOKEN}`;
}

const reviewResponse = await fetch(`${baseUrl}/api/reviews/local`, {
  method: "POST",
  headers,
  body: JSON.stringify({
    files: [
      {
        filename: "src/demo.ts",
        status: "modified",
        additions: 2,
        deletions: 0,
        changes: 2,
        content: "export function demo(input: string) {\n  return eval(input);\n}\n",
        patch:
          "@@ -1,2 +1,3 @@\n export function demo(input: string) {\n+  console.log(input);\n+  return eval(input);\n }\n",
      },
    ],
  }),
});

if (reviewResponse.status === 404) {
  // 生产环境通常关闭本地 Review 接口；这种情况下健康检查通过就算 smoke 成功。
  console.log(JSON.stringify({ ok: true, health, ready, localReview: "disabled" }, null, 2));
  process.exit(0);
}

if (!reviewResponse.ok) {
  throw new Error(`local review failed: ${reviewResponse.status} ${await reviewResponse.text()}`);
}

const review = await reviewResponse.json();

const eventsResponse = await fetch(`${baseUrl}${review.eventsUrl}`);
const reader = eventsResponse.body?.getReader();
if (!reader) throw new Error("SSE response body is empty.");

const decoder = new TextDecoder();
let buffer = "";
let result: unknown;
const deadline = Date.now() + 5000;

// 订阅 SSE，最多等 5 秒拿到 result 事件。
while (Date.now() < deadline && !result) {
  const { value, done } = await reader.read();
  if (done) break;
  buffer += decoder.decode(value, { stream: true });

  for (const block of buffer.split("\n\n")) {
    const dataLine = block.split("\n").find((line) => line.startsWith("data: "));
    if (!dataLine) continue;
    const event = JSON.parse(dataLine.slice(6)) as { type: string; result?: unknown };
    if (event.type === "result") result = event.result;
  }
}

await reader.cancel();
if (!result) throw new Error("Smoke review did not finish in time.");

console.log(JSON.stringify({ ok: true, health, ready, review }, null, 2));
