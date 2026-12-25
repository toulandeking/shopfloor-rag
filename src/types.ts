export type DocumentStatus = "active" | "archived";

export interface DocumentMetadata {
  doc_id: string;
  title: string;
  type: string;
  plant: string;
  line: string;
  equipment_model: string;
  version: string;
  effective_date: string;
  status: DocumentStatus;
  owner: string;
  source: string;
  issue_date?: string;
  obsolete_date?: string;
  supersedes?: string;
  superseded_by?: string;
  related_docs?: string;
}

export interface LoadedDocument {
  metadata: DocumentMetadata;
  body: string;
  filePath: string;
}

export interface Chunk {
  chunk_id: string;
  doc_id: string;
  version: string;
  doc_key: string;
  title: string;
  type: string;
  status: DocumentStatus;
  effective_date: string;
  plant: string;
  line: string;
  equipment_model: string;
  section_path: string[];
  section_ref: string;
  heading_level: number;
  text: string;
  embedding_text: string;
  char_count: number;
  chunk_index: number;
}
