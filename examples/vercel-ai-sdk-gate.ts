/** npm install ai @ai-sdk/mcp @ai-sdk/openai @modelcontextprotocol/sdk
 * Run with OPENAI_API_KEY, VLS_API_KEY, DEPLOYMENT_URL and EXPECTED_RELEASE.
 * DEPLOYMENT_URL points to a public JSON marker with {"release":"<CI artifact id>"}.
 */
import { createMCPClient } from "@ai-sdk/mcp";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { generateText, stepCountIs } from "ai";
import { openai } from "@ai-sdk/openai";

export async function verifyBeforeFinalAnswer(
  deploymentUrl: string,
  expectedRelease: string,
  task: string,
): Promise<string> {
  const key = process.env.VLS_API_KEY;
  if (!key || !/^vls_[A-Za-z0-9_-]{43}$/.test(key)) throw new Error("Set VLS_API_KEY");
  const target = new URL(deploymentUrl);
  if (target.protocol !== "https:" || target.username || target.password || target.search || target.hash) {
    throw new Error("Use a public HTTPS marker without credentials, query parameters, or fragments");
  }
  if (!expectedRelease) throw new Error("Set EXPECTED_RELEASE from trusted CI");

  // The published package bridges MCP over stdio. Do not forward model or CI secrets.
  const bridgeEnv: Record<string, string> = { VLS_API_KEY: key };
  for (const name of ["PATH", "HOME", "USERPROFILE", "SystemRoot", "TEMP", "TMP", "TMPDIR"]) {
    const value = process.env[name];
    if (value) bridgeEnv[name] = value;
  }
  const client = await createMCPClient({
    transport: new StdioClientTransport({
      command: "npx",
      args: ["-y", "@creatordeskai/verify-live-state@1.0.0"],
      env: bridgeEnv,
    }),
  });
  try {
    const tools = await client.tools();
    const draft = await generateText({
      model: openai("gpt-4.1"),
      prompt: task,
      tools,
      stopWhen: stepCountIs(3),
    });

    // The final gate is deterministic. The model cannot declare its own check successful.
    const response = await fetch("https://api.creatordeskai.com/v1/verify-live-state", {
      method: "POST",
      redirect: "error",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        target_url: deploymentUrl,
        phase: "final",
        checks: [{ type: "json_path_equals", target: "/release", expected: expectedRelease }],
      }),
      signal: AbortSignal.timeout(12_000),
    });
    if (!response.ok) throw new Error(`Verification unavailable (HTTP ${response.status})`);
    const proof: unknown = await response.json();
    if (
      !proof || typeof proof !== "object" ||
      !("verdict" in proof) || proof.verdict !== "PASS" ||
      !("target_url" in proof) || proof.target_url !== deploymentUrl ||
      !("receipt_id" in proof) || typeof proof.receipt_id !== "string" || !proof.receipt_id.trim()
    ) throw new Error("Live deployment did not pass verification");
    return `${draft.text}\n\nLive check: PASS (${proof.receipt_id})`;
  } finally {
    await client.close();
  }
}

if (process.env.DEPLOYMENT_URL && process.env.EXPECTED_RELEASE) {
  verifyBeforeFinalAnswer(process.env.DEPLOYMENT_URL, process.env.EXPECTED_RELEASE,
    "Summarize the deployment outcome. Do not claim the live release passed until checked.")
    .then(console.log).catch(error => { console.error(error); process.exitCode = 1; });
}

