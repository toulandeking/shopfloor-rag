# RAG 学习笔记 05：M4 重排

- 日期：2026-12-28
- 状态：M4 完成
- 关联：[项目任务书](../任务书.md)、[M3 笔记](04-m3-hybrid-retrieval.md)
- M4 结果：
  - [m4-dev.jsonl](../../eval/results/m4-dev.jsonl)
  - [m4-dev-retrieval.jsonl](../../eval/results/m4-dev-retrieval.jsonl)
- 对照：
  - [M3 full](../../eval/results/m3-dev.jsonl)
  - [M3 hybrid top-6](../../eval/results/m3-top6-dev-retrieval.jsonl)

## 1. M4 的目标

M4 在 M3 混合检索的 RRF top-20 候选上加入 cross-encoder reranker，最终取 top-6：

```text
jieba BM25 + Qdrant 向量
  → RRF top-20
  → BGE reranker 对 query + candidate 逐个打分
  → top-6
  → 证据上下文 → DeepSeek
```

M3 的 BM25/向量/RRF 负责“召回得够不够”，M4 的 reranker 负责“这些候选里哪几个更直接回答这个问题”。

M4 不负责工具调用；q009 的缺陷代码表仍然是 M5 的内容。

## 2. Reranker 方案

- 模型：`Xenova/bge-reranker-base`
- 格式：本地 q8 量化 ONNX
- 模型缓存：`models/Xenova/bge-reranker-base/onnx/model_quantized.onnx`
- 推理：Node 中的 `AutoTokenizer` + `AutoModelForSequenceClassification`
- 输入 pair：

```text
query
title
section_path
text
```

有版本和状态过滤由前面的 Qdrant/BM25 阶段完成，reranker 只重排已经过滤的候选。

- 候选数：RRF top-20
- 最终数：top-6
- 保存字段：`rerankScore`、`preRerankRank`、`rerankModel`、`rerankMs`、`rerankModelLoadMs`

## 3. 检索结果

| 指标 | M3 hybrid top-6 | M4 hybrid-rerank top-6 |
|---|---:|---:|
| hit@6 | 5/6 | **6/6** |
| q001 直接 SOP#4.3 | 第 5 | 第 6，仍在 top-6 |
| q002 版本证据 | v1.1#6 第 1 | CN#3 第 1、v1.1#6 第 2 |
| q009 期望片段 | 未进入 top-6 | SOP-QA#3.2 进入 top-6，排第 1 |

### q001

M4 top-6：

```text
1. MAN-SMT-A301@v3.2#4
2. FAQ-SMT-2026Q4@v1.0#1
3. SOP-EQ-001@v1.2#1
4. CN-2026-014@v1.0#2
5. MAN-SMT-A301@v3.2#2
6. SOP-EQ-001@v1.2#4.3
```

直接写着 0.45 N·m 的 `SOP-EQ-001@v1.2#4.3` 在 rerank 后排第 6。

**M4 必须使用 top-6。** 如果为了省 token 改回 top-5，这个直接 SOP 证据会再次丢失。

### q002

M4 top-6：

```text
1. CN-2026-014@v1.0#3
2. SOP-EQ-001@v1.1#6
3. CN-2026-014@v1.0#1
4. CN-2026-014@v1.0#4
5. MAN-SMT-A301@v3.2#4
6. CN-2026-014@v1.0#2
```

`CN#3` 给出作废日期和替代版本，rerank 后升到第 1；`v1.1#6` 排第 2。历史问题仍能拿到 archived 证据。

### q009

M4 top-6：

```text
1. SOP-QA-005@v2.0#3.2
2. TRN-SMT-001@v1.0#1
3. SOP-QA-005@v2.0#2
4. SOP-EQ-010@v1.0#3
5. SOP-QA-005@v2.0#4
6. SOP-QA-005@v2.0#1
```

`SOP-QA#3.2` 从 rerank 前的第 14 位升到第 1 位，所以 M4 的 hit@6 变成 6/6。

但 `defect_codes.csv#row:D-204` 并没有被检索到，也没有调用 `lookup_defect_code`。**q009 的 hit@6 只说明命中了一个期望片段，不代表完成了多跳工具题。**

## 4. 完整生成结果

| 指标 | M3 | M4 |
|---|---:|---:|
| 生成错误 | 0 | 0 |
| 平均 token | 1712 | 2004 |
| 平均 retrieval | 337 ms | 1110 ms |
| 平均 rerank | — | 657 ms |
| 平均 generation | 3430 ms | 3166 ms |

M4 的 retrieval 平均多出约 0.8 秒，其中 rerank 本身平均约 0.66 秒；首次模型加载约 0.9 秒，后续模型加载接近 0。生成阶段时间有波动，不能据此认为 M4 生成更快。

### 答案质量

- q001：M4 直接引用 `SOP-EQ-001@v1.2#4.3`，比 M3 只依赖 CN#2 更强；
- q002：M4 正确说明 v1.1 作废、v1.2 替代，并补充变更内容；
- q004：M4 正确给出停止贴片、清洁视觉/吸嘴、重新校准、连续 2 次失败升级工艺工程师；
- q005：M4 正确给出 E-102 的 15 分钟升级设备工程师；
- q006：M4 正确区分 D-204 质量异常和 E-204 设备报警；
- q007：M4 正确拒答，没有把厂区地址当作制造商总部；
- q009：答案点内容正确，但没有调用缺陷代码表工具。

如果按答案点计算，q009 的三点都答对了；但 q009 的 `requires_tool=true`，严格按工具合规它仍然没有通过。

## 5. 对 rerank 的判断

### 有效的地方

- q001 的直接 SOP 证据回来了；
- q002 把作废/替代关系证据排得更前；
- q009 的 SOP-QA#3.2 从第 14 位升到第 1 位；
- 检索 hit@6 从 5/6 提升到 6/6。

### 不能夸大的地方

1. **reranker 不是完美排序。** q001 的 MAN#4 排第一、SOP#1 排第三，CN#2 只有第四；它是“有用的重排”，不是“精准答案抽取”。
2. **q009 只是内容上答对，工具路径没有完成。** 它把 SOP-QA 中的 D-204 示例当成了依据，这不能替代 `defect_codes.csv` 的 `lookup_defect_code`。
3. **q004 出现了额外的否定性表述。** 它说“注意不要通知设备技术员”，资料只明确 E-204 连续 2 次失败应升级工艺工程师，并没有明确要求“不得通知设备技术员”。这是需要收紧的表述。
4. **hit@K 只检查是否命中任一 expected section。** q009 的期望片段有两个（`defect_codes.csv#row:D-204` 和 `SOP-QA#3.2`），命中 one-of 不等于完成 multi-hop。
5. **top-6 增加了 token。** M4 平均 token 从 1712 增加到 2004，约增加 17%。

## 6. 成本和限制

- 首次 reranker 加载约 0.9 秒；模型缓存后接近 0；
- 每题 20 个 pair 的 rerank 约 0.3–0.8 秒；
- M4 retrieval 平均约 1.1 秒，M3 约 0.34 秒；
- 模型在 Node 里运行，不占 WSL/Docker 的 4GB 限制；
- 没有使用工具，也没有用 reranker 分数做拒答阈值；
- q009 的缺陷代码表、工具调用和工具合规检查仍是 M5。

## 7. M5 要做什么

M5 进入可靠性与工具：

- 把 `defect_codes.csv` 作为只读数据源；
- 实现 `lookup_defect_code`；
- 为 q009 增加工具路由和多跳执行；
- 检查“工具题必须走工具”，避免模型靠 SOP 示例猜出正确答案；
- 加入引用校验和证据不足拒答；
- 继续保留 current/history 过滤；
- 不再用 holdout 调参。

M4 的结论是：**rerank 能改善证据排序，但不能替代工具，也不能把 top-6 的噪声自动变成可靠答案。**

## 8. 自测

- 为什么 M4 必须用 top-6，而不是 top-5？
- 为什么 q009 的 hit@6=true 不代表工具题成功？
- reranker 的输入为什么使用 title + section_path + text？
- 为什么 rerank 只对 top-20 做，而不是对全部 53 个 chunk 做？
- q004 的“不要通知设备技术员”为什么需要谨慎？
- M4 相比 M3 多花了哪些成本？
