import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { loadDocuments } from "./load.ts";
import { chunkDocuments } from "./chunk.ts";

const documents = await loadDocuments();
const chunks = chunkDocuments(documents);

console.log(`documents: ${documents.length}`);

for (const document of documents) {
  const docChunks = chunks.filter(
    (chunk) => chunk.doc_key === `${document.metadata.doc_id}@v${document.metadata.version}`,
  );
  console.log(
    `- ${document.metadata.doc_id}@v${document.metadata.version} [${document.metadata.status}] chunks=${docChunks.length}`,
  );
}

const lengths = chunks.map((chunk) => chunk.char_count);
const minChars = Math.min(...lengths);
const maxChars = Math.max(...lengths);
const averageChars = Math.round(
  lengths.reduce((total, value) => total + value, 0) / chunks.length,
);

console.log(`chunks: ${chunks.length}`);
console.log(`char_count: min=${minChars} max=${maxChars} avg=${averageChars}`);

const duplicateIds = chunks
  .map((chunk) => chunk.chunk_id)
  .filter((id, index, ids) => ids.indexOf(id) !== index);
if (duplicateIds.length > 0) {
  throw new Error(`duplicate chunk ids: ${duplicateIds.join(", ")}`);
}

const outDir = path.join(process.cwd(), "data", "index");
const outPath = path.join(outDir, "chunks.jsonl");
await mkdir(outDir, { recursive: true });
await writeFile(
  outPath,
  chunks.map((chunk) => JSON.stringify(chunk)).join("\n") + "\n",
  "utf8",
);

console.log(`wrote: ${path.relative(process.cwd(), outPath)}`);
