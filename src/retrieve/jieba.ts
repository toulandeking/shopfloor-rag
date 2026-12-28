import { Jieba } from "@node-rs/jieba";
import { dict } from "@node-rs/jieba/dict.js";
import {
  extractTechnicalTokens,
  normalizeSearchText,
  removeTechnicalTokens,
  type Tokenizer,
} from "./tokenize.ts";

const CUSTOM_WORDS = [
  "吸嘴 100",
  "贴片头 100",
  "扭矩扳手 100",
  "视觉对位失败 100",
  "连续吸附测试 100",
  "连锡 100",
  "质量工程师 100",
  "工艺工程师 100",
  "维修记录 100",
  "真空压力不足 100",
];

const jieba = Jieba.withDict(dict);
jieba.loadDict(Buffer.from(CUSTOM_WORDS.join("\n"), "utf8"));

function tokenizeWithJieba(text: string): string[] {
  const normalized = normalizeSearchText(text);
  const tokens = extractTechnicalTokens(normalized);
  const withoutTechnical = removeTechnicalTokens(normalized);

  for (const word of jieba.cut(withoutTechnical, true)) {
    const token = word.trim();
    if (token && /[\p{L}\p{N}]/u.test(token)) {
      tokens.push(token.toLowerCase());
    }
  }

  return tokens;
}

export const jiebaTokenizer: Tokenizer = {
  name: "jieba",
  tokenize: tokenizeWithJieba,
};
