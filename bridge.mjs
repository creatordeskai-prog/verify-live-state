#!/usr/bin/env node
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { CallToolRequestSchema, ListToolsRequestSchema } from "@modelcontextprotocol/sdk/types.js";

const key = process.env.VLS_API_KEY?.trim();
if (key && !/^vls_[A-Za-z0-9_-]{43}$/.test(key)) {
  process.stderr.write("Verify Live State: VLS_API_KEY has the wrong format.\n");
  process.exit(2);
}
const id = {name:"verify-live-state", version:"1.0.0"};
const upstream = new Client(id);
const local = new Server(id, {
  capabilities: {tools:{}},
  instructions: "Checks known public HTTPS endpoints against explicit requirements. A receipt is scoped evidence, not authorization to act. This bridge never signs or pays an x402 quote.",
});
const tools = new Set(["verify_live_state", "verify_receipt"]);
// The public profile rejects credentials. Keep the existing key-authenticated
// route for owner-scoped receipts; never retry or forward a key to the public profile.
const endpoint = key ? "https://creatordeskai.com/mcp" : "https://api.creatordeskai.com/mcp/verify-live-state";
const remote = new StreamableHTTPClientTransport(new URL(endpoint), {
  requestInit: {redirect:"error", headers:key ? {Authorization:"Bearer "+key} : {}},
});
local.setRequestHandler(ListToolsRequestSchema, async (_req, {signal}) => {
  const {tools: result} = await upstream.listTools(undefined, {signal,timeout:15000});
  return {tools:result.filter(t => tools.has(t.name))};
});
local.setRequestHandler(CallToolRequestSchema, (req, {signal}) => {
  const {name, arguments: args} = req.params;
  if (!tools.has(name)) return {isError:true,content:[{type:"text",text:"Unknown verification tool."}]};
  return upstream.callTool({name,arguments:args},undefined,{signal,timeout:20000});
});
let closing = false;
async function close() {
  if (closing) return;
  closing = true;
  await Promise.allSettled([local.close(),upstream.close()]);
}
process.once("SIGINT",()=>void close());
process.once("SIGTERM",()=>void close());
local.onclose=()=>void close();
try {
  await upstream.connect(remote,{timeout:12000});
  await local.connect(new StdioServerTransport());
} catch {
  process.stderr.write("Verify Live State: could not connect to the remote MCP endpoint.\n");
  process.exitCode=1;
  await close();
}
