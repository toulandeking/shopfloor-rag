import "dotenv/config";
import { QdrantClient } from "@qdrant/js-client-rest";

export const QDRANT_URL = process.env.QDRANT_URL ?? "http://localhost:6333";
export const QDRANT_COLLECTION =
  process.env.QDRANT_COLLECTION ?? "shopfloor_chunks";

export function createQdrantClient(): QdrantClient {
  return new QdrantClient({
    url: QDRANT_URL,
    apiKey: process.env.QDRANT_API_KEY || undefined,
  });
}
