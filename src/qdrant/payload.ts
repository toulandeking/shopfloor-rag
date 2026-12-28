import { createHash } from "node:crypto";
import type { Chunk } from "../types.ts";

/**
 * Qdrant point IDs must be unsigned integers or UUIDs.
 * Derive a deterministic 48-bit integer from chunk_id and keep chunk_id
 * itself in the payload for source references and debugging.
 */
export function pointIdForChunk(chunkId: string): number {
  const hex = createHash("sha256").update(chunkId).digest("hex").slice(0, 12);
  return Number.parseInt(hex, 16);
}

export function chunkToPayload(chunk: Chunk): Record<string, unknown> {
  const effectiveTs = Date.parse(chunk.effective_date);
  if (Number.isNaN(effectiveTs)) {
    throw new Error(
      `Invalid effective_date for ${chunk.chunk_id}: ${chunk.effective_date}`,
    );
  }

  return {
    ...chunk,
    effective_ts: effectiveTs,
  };
}

export function payloadToChunk(payload: Record<string, unknown>): Chunk {
  for (const field of [
    "chunk_id",
    "doc_id",
    "doc_key",
    "title",
    "status",
    "version",
    "effective_date",
    "section_ref",
    "text",
  ] as const) {
    if (typeof payload[field] !== "string") {
      throw new Error(`Qdrant payload is missing string field "${field}"`);
    }
  }

  if (!Array.isArray(payload.section_path)) {
    throw new Error('Qdrant payload is missing array field "section_path"');
  }

  return payload as unknown as Chunk;
}
