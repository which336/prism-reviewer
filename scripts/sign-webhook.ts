import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createGitHubSignature } from "../src/github/webhook.js";

const [, , fixturePath, secret = "prism-dev-secret"] = process.argv;

if (!fixturePath) {
  console.error("用法：npm run github:sign-webhook -- fixtures/github/pull_request.opened.json <secret>");
  process.exit(1);
}

const absolutePath = resolve(fixturePath);
const body = readFileSync(absolutePath);
const signature = createGitHubSignature(body, secret);

console.log(
  JSON.stringify(
    {
      fixture: absolutePath,
      secret,
      headers: {
        "x-github-event": "pull_request",
        "x-hub-signature-256": signature,
        "content-type": "application/json",
      },
      curl: [
        "curl -X POST http://localhost:8080/webhooks/github",
        '-H "x-github-event: pull_request"',
        `-H "x-hub-signature-256: ${signature}"`,
        '-H "content-type: application/json"',
        `--data-binary "@${absolutePath}"`,
      ].join(" "),
    },
    null,
    2,
  ),
);
