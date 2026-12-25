import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import matter from "gray-matter";
import type {
  DocumentMetadata,
  DocumentStatus,
  LoadedDocument,
} from "../types.ts";

const REQUIRED_FIELDS = [
  "doc_id",
  "title",
  "type",
  "plant",
  "line",
  "equipment_model",
  "version",
  "effective_date",
  "status",
  "owner",
  "source",
] as const;

function requiredString(
  data: Record<string, unknown>,
  field: string,
  filePath: string,
): string {
  const value = data[field];
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new Error(`${filePath}: missing or empty frontmatter field "${field}"`);
  }
  return value.trim();
}

function optionalString(
  data: Record<string, unknown>,
  field: string,
): string | undefined {
  const value = data[field];
  if (value === undefined || value === null || value === "") return undefined;
  return String(value).trim();
}

function parseMetadata(
  data: Record<string, unknown>,
  filePath: string,
): DocumentMetadata {
  for (const field of REQUIRED_FIELDS) {
    requiredString(data, field, filePath);
  }

  const status = requiredString(data, "status", filePath);
  if (status !== "active" && status !== "archived") {
    throw new Error(
      `${filePath}: invalid status "${status}" (expected active or archived)`,
    );
  }

  return {
    doc_id: requiredString(data, "doc_id", filePath),
    title: requiredString(data, "title", filePath),
    type: requiredString(data, "type", filePath),
    plant: requiredString(data, "plant", filePath),
    line: requiredString(data, "line", filePath),
    equipment_model: requiredString(data, "equipment_model", filePath),
    version: requiredString(data, "version", filePath),
    effective_date: requiredString(data, "effective_date", filePath),
    status: status as DocumentStatus,
    owner: requiredString(data, "owner", filePath),
    source: requiredString(data, "source", filePath),
    issue_date: optionalString(data, "issue_date"),
    obsolete_date: optionalString(data, "obsolete_date"),
    supersedes: optionalString(data, "supersedes"),
    superseded_by: optionalString(data, "superseded_by"),
    related_docs: optionalString(data, "related_docs"),
  };
}

export function getDocKey(metadata: DocumentMetadata): string {
  return `${metadata.doc_id}@v${metadata.version}`;
}

export async function loadDocument(filePath: string): Promise<LoadedDocument> {
  const raw = await readFile(filePath, "utf8");
  const parsed = matter(raw);
  const metadata = parseMetadata(
    parsed.data as Record<string, unknown>,
    filePath,
  );

  return {
    metadata,
    body: parsed.content.trim(),
    filePath,
  };
}

export async function loadDocuments(
  docsDir = path.join(process.cwd(), "data", "docs"),
): Promise<LoadedDocument[]> {
  const entries = await readdir(docsDir, { withFileTypes: true });
  const files = entries
    .filter((entry) => entry.isFile() && entry.name.toLowerCase().endsWith(".md"))
    .map((entry) => path.join(docsDir, entry.name))
    .sort((a, b) => a.localeCompare(b, "zh-Hans-CN"));

  const documents = await Promise.all(files.map((file) => loadDocument(file)));

  const seen = new Map<string, string>();
  for (const doc of documents) {
    const key = getDocKey(doc.metadata);
    const previous = seen.get(key);
    if (previous) {
      throw new Error(
        `Duplicate document key ${key}: ${previous} and ${doc.filePath}`,
      );
    }
    seen.set(key, doc.filePath);
  }

  return documents;
}
