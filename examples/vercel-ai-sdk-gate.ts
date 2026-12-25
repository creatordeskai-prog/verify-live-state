/**
 * Owner-controlled server-side completion gate for an already-generated AI SDK draft.
 * No model call, MCP tool exposure, dependency install, credential reads, or auto-run.
 * See vercel-ai-sdk-gate/README.md for exact owner approval and workflow integration.
 */
import { prepareGate } from "./vercel-ai-sdk-gate/gate.mjs";
export { prepareGate, digest, readManifest, claimIn } from "./vercel-ai-sdk-gate/gate.mjs";

/** Construct gate before work; pass actual awaited non-streaming SDK result from trusted host. */
export async function verifyBeforeFinalAnswer(gate: ReturnType<typeof prepareGate>, generatedResult: unknown) {
  // The generated text is never emitted. Only a scoped, deterministic result can be used.
  return gate.finish(generatedResult);
}
