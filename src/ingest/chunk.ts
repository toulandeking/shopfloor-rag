import type { Chunk, LoadedDocument } from "../types.ts";
import { getDocKey } from "./load.ts";

export const DEFAULT_MAX_CHARS = 500;
export const DEFAULT_OVERLAP_CHARS = 60;

interface MarkdownSection {
  level: number;
  title: string;
  content: string;
  sectionPath: string[];
}

const HEADING_RE = /^(#{1,6})\s+(.+?)\s*#*\s*$/;
const SECTION_REF_RE = /^(\d+(?:\.\d+)*)[.、]?\s+/;

export function extractSectionRef(title: string): string {
  const match = title.match(SECTION_REF_RE);
  return match ? match[1] : title.trim();
}

export function parseMarkdownSections(body: string): MarkdownSection[] {
  const lines = body.replace(/\r\n?/g, "\n").split("\n");
  const headings: Array<{ line: number; level: number; title: string }> = [];

  for (let i = 0; i < lines.length; i += 1) {
    const match = lines[i].match(HEADING_RE);
    if (!match) continue;
    headings.push({
      line: i,
      level: match[1].length,
      title: match[2].trim(),
    });
  }

  const sections: MarkdownSection[] = [];
  const stack: Array<{ level: number; title: string }> = [];

  for (let i = 0; i < headings.length; i += 1) {
    const heading = headings[i];

    while (stack.length > 0 && stack[stack.length - 1].level >= heading.level) {
      stack.pop();
    }
    stack.push({ level: heading.level, title: heading.title });

    const nextLine = i + 1 < headings.length ? headings[i + 1].line : lines.length;
    const content = lines.slice(heading.line + 1, nextLine).join("\n").trim();

    // H1 是文档标题；真正的 SOP 内容从 H2 开始。
    if (heading.level === 1 || content.length === 0) continue;

    sections.push({
      level: heading.level,
      title: heading.title,
      content,
      sectionPath: stack
        .filter((entry) => entry.level >= 2)
        .map((entry) => entry.title),
    });
  }

  return sections;
}

function isTableBlock(text: string): boolean {
  const lines = text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
  return lines.length >= 2 && lines.every((line) => line.startsWith("|"));
}

function splitBySentence(text: string): string[] {
  const sentences = text.match(/[^。！？!?]+[。！？!?]?/g);
  return (sentences ?? [text]).map((sentence) => sentence.trim()).filter(Boolean);
}

function hardSplit(text: string, maxChars: number): string[] {
  const chunks: string[] = [];
  let cursor = 0;
  while (cursor < text.length) {
    const end = Math.min(cursor + maxChars, text.length);
    chunks.push(text.slice(cursor, end).trim());
    cursor = end;
  }
  return chunks.filter(Boolean);
}

function splitOversizedBlock(block: string, maxChars: number): string[] {
  if (block.length <= maxChars || isTableBlock(block)) return [block];

  const pieces: string[] = [];
  let buffer = "";

  for (const line of block.split("\n")) {
    const candidate = buffer ? `${buffer}\n${line}` : line;

    if (candidate.length <= maxChars) {
      buffer = candidate;
      continue;
    }

    if (buffer) {
      pieces.push(buffer);
      buffer = "";
    }

    if (line.length <= maxChars) {
      buffer = line;
      continue;
    }

    const sentencePieces = splitBySentence(line);
    const sentenceBuffer: string[] = [];
    let sentencePiece = "";

    for (const sentence of sentencePieces) {
      if (sentence.length > maxChars) {
        if (sentencePiece) {
          sentenceBuffer.push(sentencePiece);
          sentencePiece = "";
        }
        sentenceBuffer.push(...hardSplit(sentence, maxChars));
        continue;
      }

      const next = sentencePiece ? sentencePiece + sentence : sentence;
      if (next.length <= maxChars) {
        sentencePiece = next;
      } else {
        if (sentencePiece) sentenceBuffer.push(sentencePiece);
        sentencePiece = sentence;
      }
    }

    if (sentencePiece) sentenceBuffer.push(sentencePiece);
    if (sentenceBuffer.length > 0) {
      pieces.push(...sentenceBuffer.slice(0, -1));
      buffer = sentenceBuffer[sentenceBuffer.length - 1];
    }
  }

  if (buffer) pieces.push(buffer);
  return pieces.filter(Boolean);
}

export function splitLongText(
  text: string,
  maxChars = DEFAULT_MAX_CHARS,
  overlapChars = DEFAULT_OVERLAP_CHARS,
): string[] {
  if (text.length <= maxChars) return [text];

  const paragraphs = text
    .split(/\n{2,}/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);

  const pieces = paragraphs.flatMap((paragraph) =>
    splitOversizedBlock(paragraph, maxChars),
  );

  const chunks: string[] = [];
  let current = "";

  for (const piece of pieces) {
    if (!current) {
      current = piece;
      continue;
    }

    if (current.length + 2 + piece.length <= maxChars) {
      current = `${current}\n\n${piece}`;
      continue;
    }

    chunks.push(current);

    if (overlapChars > 0 && piece.length < maxChars) {
      const available = Math.max(0, maxChars - piece.length - 2);
      const overlapLength = Math.min(overlapChars, available);
      const tail =
        overlapLength > 0 ? current.slice(-overlapLength) : "";
      current = tail ? `${tail}\n\n${piece}` : piece;
    } else {
      current = piece;
    }
  }

  if (current) chunks.push(current);
  return chunks;
}

export function chunkDocument(
  document: LoadedDocument,
  options: { maxChars?: number; overlapChars?: number } = {},
): Chunk[] {
  const maxChars = options.maxChars ?? DEFAULT_MAX_CHARS;
  const overlapChars = options.overlapChars ?? DEFAULT_OVERLAP_CHARS;
  const metadata = document.metadata;
  const docKey = getDocKey(metadata);
  const sections = parseMarkdownSections(document.body);

  const chunks: Chunk[] = [];
  let chunkIndex = 0;

  for (const section of sections) {
    const sectionRef = extractSectionRef(section.title);
    const pieces = splitLongText(section.content, maxChars, overlapChars);

    for (let pieceIndex = 0; pieceIndex < pieces.length; pieceIndex += 1) {
      const text = pieces[pieceIndex];
      chunks.push({
        chunk_id: `${docKey}#${sectionRef}#c${pieceIndex}`,
        doc_id: metadata.doc_id,
        version: metadata.version,
        doc_key: docKey,
        title: metadata.title,
        type: metadata.type,
        status: metadata.status,
        effective_date: metadata.effective_date,
        plant: metadata.plant,
        line: metadata.line,
        equipment_model: metadata.equipment_model,
        section_path: section.sectionPath,
        section_ref: sectionRef,
        heading_level: section.level,
        text,
        embedding_text: [
          `doc_id: ${metadata.doc_id}`,
          `version: v${metadata.version}`,
          `title: ${metadata.title}`,
          `type: ${metadata.type}`,
          `plant: ${metadata.plant}`,
          `line: ${metadata.line}`,
          `equipment_model: ${metadata.equipment_model}`,
          `section: ${section.sectionPath.join(" > ")}`,
          text,
        ].join("\n\n"),
        char_count: text.length,
        chunk_index: chunkIndex,
      });
      chunkIndex += 1;
    }
  }

  return chunks;
}

export function chunkDocuments(
  documents: LoadedDocument[],
  options: { maxChars?: number; overlapChars?: number } = {},
): Chunk[] {
  return documents.flatMap((document) => chunkDocument(document, options));
}
