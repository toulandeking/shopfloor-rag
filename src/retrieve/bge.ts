import "dotenv/config";
import path from "node:path";
import { env, pipeline } from "@huggingface/transformers";
import type { FeatureExtractionPipeline } from "@huggingface/transformers";

// Download/cache the model inside the project. `models/` is ignored by Git.
env.cacheDir = path.join(process.cwd(), "models");

if (process.env.HF_ENDPOINT) {
  env.remoteHost = process.env.HF_ENDPOINT.replace(/\/+$/, "") + "/";
}

export const BGE_MODEL_ID = process.env.BGE_MODEL ?? "Xenova/bge-small-zh-v1.5";

let extractorPromise: Promise<FeatureExtractionPipeline> | null = null;

async function getExtractor(): Promise<FeatureExtractionPipeline> {
  if (!extractorPromise) {
    extractorPromise = pipeline("feature-extraction", BGE_MODEL_ID);
  }
  return extractorPromise;
}

export async function embedTexts(
  texts: string[],
  batchSize = 16,
): Promise<number[][]> {
  if (texts.length === 0) return [];

  const extractor = await getExtractor();
  const vectors: number[][] = [];

  for (let start = 0; start < texts.length; start += batchSize) {
    const batch = texts.slice(start, start + batchSize);
    const output = await extractor(batch, {
      pooling: "cls",
      normalize: true,
    });

    const dims = output.dims;
    const dimension = dims[dims.length - 1];
    const data = output.data as Float32Array;

    for (let index = 0; index < batch.length; index += 1) {
      const begin = index * dimension;
      vectors.push(Array.from(data.slice(begin, begin + dimension)));
    }
  }

  return vectors;
}

export async function embedQuery(query: string): Promise<number[]> {
  const [vector] = await embedTexts([query]);
  if (!vector) {
    throw new Error("BGE returned no embedding for the query");
  }
  return vector;
}
