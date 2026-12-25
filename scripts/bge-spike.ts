import "dotenv/config";
import path from "node:path";
import { env, pipeline } from "@huggingface/transformers";

// Keep downloaded model files inside the project, so they stay out of Git.
env.cacheDir = path.join(process.cwd(), "models");

if (process.env.HF_ENDPOINT) {
  env.remoteHost = process.env.HF_ENDPOINT.replace(/\/+$/, "") + "/";
}

const modelId = process.env.BGE_MODEL ?? "Xenova/bge-small-zh-v1.5";
const texts = [
  "吸嘴更换时，现行规范要求的扭矩是多少？",
  "更换吸嘴需要使用的扭矩值",
];

const extractor = await pipeline("feature-extraction", modelId);
const output = await extractor(texts, {
  pooling: "cls",
  normalize: true,
});

const dims = output.dims;
const vectorSize = dims[dims.length - 1];
const data = output.data as Float32Array;
const [a, b] = [data.slice(0, vectorSize), data.slice(vectorSize, vectorSize * 2)];

let dot = 0;
let normA = 0;
let normB = 0;
for (let i = 0; i < vectorSize; i += 1) {
  dot += a[i] * b[i];
  normA += a[i] * a[i];
  normB += b[i] * b[i];
}

const cosine = dot / (Math.sqrt(normA) * Math.sqrt(normB));

console.log(`model: ${modelId}`);
console.log(`dims: ${JSON.stringify(dims)}`);
console.log(`values: ${Array.from(data).slice(0, 8).join(", ")}`);
console.log(`cosine similarity: ${cosine.toFixed(4)}`);
