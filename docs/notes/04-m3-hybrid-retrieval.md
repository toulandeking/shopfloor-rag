# RAG 学习笔记 04：M3 混合检索与 RRF

- 日期：2026-12-28
- 状态：M3 完成
- 关联：[项目任务书](../任务书.md)、[M2 笔记](03-m2-qdrant-filter.md)
- M3 最终结果（默认 jieba）：
  - [m3-dev.jsonl](../../eval/results/m3-dev.jsonl)
  - [m3-dev-retrieval.jsonl](../../eval/results/m3-dev-retrieval.jsonl)
  - [m3-bm25-dev-retrieval.jsonl](../../eval/results/m3-bm25-dev-retrieval.jsonl)
- bigram 对照：
  - [m3-bigram-dev.jsonl](../../eval/results/m3-bigram-dev.jsonl)
  - [m3-bigram-dev-retrieval.jsonl](../../eval/results/m3-bigram-dev-retrieval.jsonl)
  - [m3-bigram-bm25-dev-retrieval.jsonl](../../eval/results/m3-bigram-bm25-dev-retrieval.jsonl)
- vector 对照：[m3-vector-dev-retrieval.jsonl](../../eval/results/m3-vector-dev-retrieval.jsonl)

## 1. M3 的目标

M3 在 M2 的“Qdrant 向量检索 + current/history 过滤”之上，加入 BM25 词法检索，再用 RRF 融合：

```text
问题 → current/history 过滤
     → Qdrant 向量 top-20
     → BM25 top-20
     → RRF 融合
     → 最终 top-5
     → 证据上下文 → DeepSeek
```

M3 要做的是验证：

- BM25 和向量各自擅长什么；
- 混合检索是否比单路检索更好；
- 中文分词器会不会改变结果；
- 旧版过滤规则在混合检索里是否仍然有效。

M3 不包含 rerank、工具、引用校验和 UI。

## 2. BM25 与分词

BM25 先做成进程内索引：

- 语料：`doc_key + title + section_path + text`；
- 技术 token 先保护：`SOP-EQ-001`、`SMT-A301`、`E-102`、`D-204`、`v1.1`、`0.45`；
- 中文分词对比两种方案：
  - bigram：中文二元组，零依赖；
  - jieba：`@node-rs/jieba`，词级分词 + 自定义领域词典；
- BM25 参数：`k1 = 1.2`，`b = 0.75`；
- 查询时沿用 M2 的 current/history 过滤范围：current 不包含 archived，history 包含；
- BM25 与 Qdrant 各自取 20 个候选，再 RRF 取 5。

jieba 使用的自定义词包括：

```text
吸嘴、贴片头、扭矩扳手、视觉对位失败、连续吸附测试、
连锡、质量工程师、工艺工程师、维修记录、真空压力不足
```

## 3. 检索结果

三种策略的 dev 检索结果：

| 策略 | tokenizer | hit@5 |
|---|---|---:|
| vector | 无 | 5/6 |
| BM25 | bigram | 6/6 |
| BM25 | jieba | 5/6 |
| hybrid | bigram | 5/6 |
| hybrid | jieba | 5/6 |

### 一个容易误读的指标

BM25-only 的 bigram 是 6/6，但其中 q009 的 hit@5=true 是因为命中了 `SOP-QA-005@v2.0#3.2`，这并不代表 q009 能回答。q009 仍然需要缺陷代码表工具，M3 的答案仍然是“资料不足”。**hit@5 不能替代答案正确性。**

## 4. 完整生成结果对比

| 指标 | bigram | jieba |
|---|---:|---:|
| 人工检查 | 6/7 | 6/7 |
| 检索 hit@5 | 5/6 | 5/6 |
| 生成错误 | 0 | 0 |
| 平均 token | 1680 | 1712 |
| 平均 retrieval | 311 ms | 337 ms |
| 平均 generation | 3280 ms | 3430 ms |

两者都只有 q009 失败，属于 M5 的工具缺口。

### q001：jieba 的直接 SOP 证据更好

bigram hybrid 的 q001 top-5：

```text
MAN-SMT-A301@v3.2#4
CN-2026-014@v1.0#4
CN-2026-014@v1.0#2
FAQ-SMT-2026Q4@v1.0#1
SOP-EQ-001@v1.2#3
```

`SOP-EQ-001@v1.2#4.3` 被挤出 top-5。答案仍然正确，但模型只能说明“提供的 SOP 摘录没有直接列出扭矩，数值依据来自变更通知”。

jieba hybrid 的 q001 top-5：

```text
CN-2026-014@v1.0#2
FAQ-SMT-2026Q4@v1.0#1
MAN-SMT-A301@v3.2#4
CN-2026-014@v1.0#4
SOP-EQ-001@v1.2#4.3
```

直接写着 0.45 N·m 的 SOP 段落回到 top-5，模型直接引用了 `[SOP-EQ-001@v1.2#4.3]`。

### q002

两种 tokenizer 都能回答 v1.1 于 2026-11-20 作废、由 v1.2 替代。bigram 版本额外加了“资料没有当前日期”的谨慎说明；jieba 版本更简洁。

### 其它题

q004、q005、q006 两种 tokenizer 的核心答案都正确；q007 都正确拒答；q009 都仍然无法回答。

## 5. 为什么选 jieba

最终选择 **jieba** 作为 M3 默认 tokenizer：

- 两种 tokenizer 的 hybrid hit@5 和人工正确率相同；
- jieba 让 q001 的直接 SOP 证据回到 top-5；
- q002 的 hybrid 仍然正确；
- 技术代码经过正则保护，不会被切坏；
- jieba 的额外延迟和 token 增加在可接受范围；
- 自定义领域词典对 SOP 术语有帮助。

保留 bigram 作为对照：

```powershell
npm run eval:dev:bigram
npm run eval:dev:retrieval:bigram
npm run eval:dev:retrieval:bigram:bm25
```

默认命令使用 jieba：

```powershell
npm run eval:dev
npm run eval:dev:retrieval
npm run eval:dev:retrieval:bm25
```

## 6. M3 的收获和限制

### 收获

1. BM25 擅长精确技术词，向量检索擅长语义和问答意图；
2. RRF 用排名融合，不需要把 BM25 分数和 cosine 分数硬转换；
3. **RRF 不保证比单路更好**。在 bigram 下，标准等权 RRF 确实把 q001 的直接 SOP 段落挤出了 top-5；
4. 分词器会改变 BM25 排名，进而改变 RRF 结果；
5. 技术代码必须先保护，再交给中文分词器；
6. 自定义领域词典是有价值的，但不能只靠词典保护代码；
7. 检索指标和答案质量必须一起看。

### 仍然存在的限制

- q009 仍需要缺陷代码表工具，M5 才能解决；
- 标准等权 RRF 的候选池和权重还可以调，但先不拍脑袋改；
- jieba BM25-only 在 q002 上不如 bigram，不过最终 hybrid 仍然命中；
- q007 的拒答引用还可以进一步精简；
- 中英文混排、版本号和单位 token 仍然值得继续关注；
- 最终才进入 M4 rerank，M3 还没做 cross-encoder 重排。

## 7. M4 要做什么

M4 进入 rerank：

- 从混合检索中取 top-20 候选；
- 用 BGE reranker 或等价方案重排；
- 取 top-6 送生成；
- 对比 M3 和 M4 的检索结果、答案质量和延迟；
- 保留 current/history 过滤；
- 不引入工具和 UI（M5）。

M3 的核心结论是：**混合检索的价值不在于“分数看起来更高级”，而在于明确知道 BM25、向量和分词器各自带来了什么，并接受混合也可能带来副作用。**

## 8. 自测

- 为什么 BM25-only 的 q009 hit@5=true，但答案仍然失败？
- 为什么 bigram hybrid 的 q001 会丢掉 SOP#4.3，而 jieba 能找回来？
- RRF 为什么使用排名而不是原始分数？
- 为什么技术代码要先保护再交给 jieba？
- 为什么最终选择 jieba 而不是 bigram？
- M4 rerank 应该从 top-20 重排到 top-6，而不是只在 top-5 里重排，原因是什么？
