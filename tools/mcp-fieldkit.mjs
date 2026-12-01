// fieldkit — a minimal MCP server for the Graveyard Shift Kit.
// Exposes sync-packet tooling to Kiro so the agent can validate fixtures,
// summarize field data, and preview merges without running the apps.
//
// Transport: stdio, newline-delimited JSON-RPC 2.0 (MCP stdio profile).
// Run: node tools/mcp-fieldkit.mjs   (configured in .kiro/settings/mcp.json)

import { createInterface } from "node:readline";
import { decodePacket, mergeEvents } from "../packages/skeleton-core/core.js";

const TOOLS = [
  {
    name: "validate_packet",
    description:
      "Validate a Graveyard Shift Kit sync packet (GSK1.…). Returns whether it decodes, its app, and its event count. Fails closed on checksum mismatch.",
    inputSchema: {
      type: "object",
      properties: { packet: { type: "string", description: "The GSK1. sync packet text" } },
      required: ["packet"],
    },
  },
  {
    name: "summarize_packet",
    description:
      "Summarize a sync packet: event counts by type and actor, plus the time range covered. Useful for reviewing field fixtures during development.",
    inputSchema: {
      type: "object",
      properties: { packet: { type: "string", description: "The GSK1. sync packet text" } },
      required: ["packet"],
    },
  },
  {
    name: "merge_preview",
    description:
      "Preview merging packet B into packet A: how many events would be added, ignored as duplicates, or rejected. Nothing is persisted.",
    inputSchema: {
      type: "object",
      properties: {
        packetA: { type: "string", description: "Base packet" },
        packetB: { type: "string", description: "Packet to merge in" },
      },
      required: ["packetA", "packetB"],
    },
  },
];

function callTool(name, args = {}) {
  if (name === "validate_packet") {
    try {
      const packet = decodePacket(args.packet);
      return { valid: true, app: packet.app, eventCount: packet.events.length, exportedAt: packet.exportedAt };
    } catch (error) {
      return { valid: false, error: error.message };
    }
  }
  if (name === "summarize_packet") {
    const packet = decodePacket(args.packet);
    const byType = {};
    const byActor = {};
    let earliest = null;
    let latest = null;
    for (const event of packet.events) {
      byType[event.type] = (byType[event.type] ?? 0) + 1;
      byActor[event.actor] = (byActor[event.actor] ?? 0) + 1;
      earliest = earliest === null ? event.ts : Math.min(earliest, event.ts);
      latest = latest === null ? event.ts : Math.max(latest, event.ts);
    }
    return {
      app: packet.app,
      eventCount: packet.events.length,
      byType,
      byActor,
      earliest: earliest ? new Date(earliest).toISOString() : null,
      latest: latest ? new Date(latest).toISOString() : null,
    };
  }
  if (name === "merge_preview") {
    const a = decodePacket(args.packetA);
    const b = decodePacket(args.packetB);
    if (a.app !== b.app) {
      return { error: `App mismatch: "${a.app}" vs "${b.app}". Packets only merge within the same app.` };
    }
    const result = mergeEvents(a.events, b.events);
    return {
      app: a.app,
      baseEvents: a.events.length,
      incomingEvents: b.events.length,
      wouldAdd: result.added,
      duplicatesIgnored: result.duplicates,
      rejected: result.rejected,
      mergedTotal: result.merged.length,
    };
  }
  throw new Error(`Unknown tool: ${name}`);
}

function handle(message) {
  const { id, method, params } = message;
  if (method === "initialize") {
    return {
      jsonrpc: "2.0",
      id,
      result: {
        protocolVersion: params?.protocolVersion ?? "2024-11-05",
        capabilities: { tools: {} },
        serverInfo: { name: "fieldkit", version: "1.0.0" },
      },
    };
  }
  if (method === "ping") return { jsonrpc: "2.0", id, result: {} };
  if (method === "tools/list") return { jsonrpc: "2.0", id, result: { tools: TOOLS } };
  if (method === "tools/call") {
    try {
      const result = callTool(params?.name, params?.arguments ?? {});
      return {
        jsonrpc: "2.0",
        id,
        result: { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] },
      };
    } catch (error) {
      return {
        jsonrpc: "2.0",
        id,
        result: { content: [{ type: "text", text: `Error: ${error.message}` }], isError: true },
      };
    }
  }
  if (id === undefined) return null; // notification — no response
  return { jsonrpc: "2.0", id, error: { code: -32601, message: `Method not found: ${method}` } };
}

const rl = createInterface({ input: process.stdin });
rl.on("line", (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;
  let message;
  try {
    message = JSON.parse(trimmed);
  } catch {
    return;
  }
  const response = handle(message);
  if (response) process.stdout.write(`${JSON.stringify(response)}\n`);
});
