# RAG 学习笔记 03：M2 Qdrant 与版本过滤

- 日期：2026-12-28
- 状态：M2 完成
- 关联：[项目任务书](../任务书.md)、[M1 基线笔记](02-m1-baseline.md)
- 结果文件：[m2-dev.jsonl](../../eval/results/m2-dev.jsonl)、[m2-dev-retrieval.jsonl](../../eval/results/m2-dev-retrieval.jsonl)
- 运行命令：
  - `npm run index:build`
  - `npm run eval:dev:retrieval`
  - `npm run eval:dev`

## 1. M2 的目标

M1 的检索是：

```text
读文档 → 切 53 个 chunk → 每次查询重新计算 53 个 embedding
       → 内存 cosine → top-5
```

M2 要解决两个问题：

1. 把 chunk 向量持久化到真实向量库，不再每次查询重算全部 chunk；
2. 把版本/状态过滤做在检索层，而不是靠 prompt 提醒模型。

M2 没有引入：

- BM25 / RRF；
- rerank；
- 工具调用；
- 引用校验；
- UI / Fastify；
- 新文档或 holdout 题。

## 2. Qdrant 索引

collection：`shopfloor_chunks`

实际构建结果：

```text
documents: 8
chunks: 53
embedding_model: Xenova/bge-small-zh-v1.5
dimension: 512
distance: Cosine
points: 53
active points: 44
archived points: 9
```

payload 中包含：

```text
chunk_id、doc_id、doc_key、version、title、type、
status、effective_date、effective_ts、
plant、line、equipment_model、
section_path、section_ref、heading_level、
text、char_count、chunk_index
```

创建了这些 payload index：

```text
status, doc_id, version, equipment_model, line, effective_ts
```

Qdrant 的 point ID 不能直接使用 `SOP-EQ-001@v1.2#4.3#c0`，所以保留 chunk_id 在 payload 中，point ID 使用 chunk_id 的确定性 48 位哈希。`index:build` 每次都重建 collection，保证索引和源文档一致。

## 3. 查询模式与过滤

新增两种模式：

| 模式 | 查询过滤 | 用途 |
|---|---|---|
| `current` | `status=active` 且 `effective_ts<=asOf` | 现行版本问题，默认模式 |
| `history` | 不限制 status，包含 active + archived | 旧版、作废、版本对比问题 |

默认 `asOf` 为 `2026-12-25`，用于评测复现。

查询模式用确定性规则判断：

```text
旧版、旧版本、归档、archived、作废、失效、历史、
之前、以前、变更、更改、差异、对比、相比、上一版、v1.1
```

命中则走 `history`，否则走 `current`。也可以用：

```powershell
npm run retrieve -- --mode history "问题"
npm run ask -- --mode current "问题"
```

手动覆盖。

此外，问题中出现 `SMT-A301` 或 `SMT-01` 时，会自动附加 `equipment_model` / `line` 过滤。当前语料中这两个字段基本一致，所以它在现有数据上区分度不大；但过滤结构已经支持，以后扩展产线/设备时有基础。

过滤是在 Qdrant 查询内部完成的，没有先取 top-5 再删 archived。后者会造成有效结果数量不足。

## 4. M2 dev 7 题结果

| 题号 | 类型 | mode | hit@5 | 人工检查 |
|---|---|---|---:|---|
| q001 | 单跳事实 | current | true | 正确回答现行 0.45 N·m；top-5 中没有 v1.1 archived |
| q002 | 版本 | history | true | 正确回答 v1.1 自 2026-11-20 作废、由 v1.2 替代；检索到 v1.1#6 历史记录 |
| q004 | 流程 | current | true | 正确回答 E-204 先停止贴片、连续 2 次失败升级工艺工程师 |
| q005 | 流程 | current | true | 正确回答 E-102 15 分钟未恢复升级设备工程师 |
| q006 | 质量异常 | current | true | 正确回答停线、隔离、通知质量工程师，30 分钟内初步判定 |
| q007 | 无答案 | current | n/a | 正确拒答，说明资料不包含制造商总部城市 |
| q009 | 多跳工具 | current | false | 没有缺陷代码表工具，无法回答；属于 M5 的预期失败 |

汇总：

- 检索 hit@5：**5/6**；
- 生成错误：**0**；
- 人工检查：**6/7**（q009 预期失败）；
- token：1133–2418，平均约 1705；
- retrieval：267–482 ms，平均约 306 ms；
- generation：1405–5178 ms，平均约 3097 ms。

M1 → M2 的一些对比：

| 指标 | M1 | M2 |
|---|---:|---:|
| retrieval 平均耗时 | 752 ms | 306 ms |
| generation 平均耗时 | 3536 ms | 3097 ms |
| token 平均用量 | 1831 | 1705 |
| q001 的 archived 污染 | 有 | 无 |

检索耗时下降主要因为 M2 每次只计算 query 的 embedding，不再重算 53 个 chunk。token 数受回答内容和模式影响，不是独立的质量指标。

## 5. 关键观察

### 5.1 q001 的版本污染消失

M1 的 q001 top-5 中同时出现了：

```text
SOP-EQ-001@v1.1#4.3 [archived]
SOP-EQ-001@v1.2#4.3 [active]
```

M2 的 current 过滤后，q001 top-5 是：

```text
FAQ-SMT-2026Q4@v1.0#1
SOP-EQ-001@v1.2#4.3
CN-2026-014@v1.0#2
CN-2026-014@v1.0#4
MAN-SMT-A301@v3.2#4
```

v1.1 不再进入当前版本问题的证据上下文。模型仍然能说明“0.55 是旧值、不得继续依据 v1.1”，但这是通过变更通知和历史说明得到的，不是把 v1.1 作为现行依据。

### 5.2 q002 仍能拿回历史版本

q002 使用 history 模式，top-5 中出现了：

```text
CN-2026-014@v1.0#3
CN-2026-014@v1.0#1
SOP-EQ-001@v1.1#6 [archived]
CN-2026-014@v1.0#4
TRN-SMT-001@v1.0#4
```

它能回答“v1.1 已于 2026-11-20 作废、由 v1.2 替代”，同时引用了 v1.1 自己的版本记录和变更通知。

### 5.3 仍然存在的噪声

- q002 的 top-5 中仍有 `TRN-SMT-001@v1.0#4` 这种无关片段，但答案没有引用它；
- q004 的 top-1 是 FAQ，q006 的 top-1 是 TRN，最终答案仍然能找对 SOP；
- q002 在回答里额外说“资料未提供当前日期”，这是一个多余的谨慎说明，不影响结论；
- q009 仍然没有缺陷代码表工具，只能安全拒答；
- 引用 ID 都来自 top-5，但逐句支撑程度还没有做严格校验。

### 5.4 这些限制属于后续阶段

- 检索排序噪声：M3 的 BM25 + RRF、M4 的 rerank；
- 缺陷代码表查询：M5 的工具；
- 引用校验、拒答规则：M5；
- query mode 目前是正则规则，不是完整查询规划器；
- 当前语料每条 doc_id 只有一个 active 版本；未来如果出现多个 active 版本，需要“最新有效版本”选择逻辑。

## 6. 我学到的

1. **版本过滤必须在检索层做**。如果在生成阶段才提醒模型，旧版已经进入上下文，模型仍然可能被污染；
2. **current 与 history 不是同一套过滤的强弱，而是两种查询意图**；
3. Qdrant 的 payload index、point ID 限制和 filter 结构，是把 RAG 从“内存 demo”推进到“可服务化检索”的关键细节；
4. query 只 embedding 一次，chunk 向量持久化，是 M2 的性能收益；
5. 检索 hit@5 没有明显提高（仍为 5/6），但**检索正确性**提高了：q001 不再召回 archived；
6. dev 与 holdout 的分界继续守住；这一轮没有运行 q003/q008/q010。

## 7. M3 要做什么

M3 进入混合检索：

- 对 chunk 文本建立 BM25；
- 向量检索 + BM25 结果做 RRF 融合；
- 保留 M2 的 Qdrant current/history 过滤；
- 比较 M2 → M3 的 dev 检索结果；
- 继续不做 rerank（M4）、工具（M5）和 UI。

M2 的过滤规则应原样保留，否则 M3 可能又把 archived 文档带回来。

## 8. 自测

- q001 在 M1 和 M2 的 top-5 中有什么不同？为什么这个变化重要？
- q002 为什么必须使用 history 模式？
- 为什么不能在 current 模式里先取 top-5 再删 archived？
- `index:build` 为什么重建 collection，而不是简单追加？
- q009 是“检索失败”还是“没有工具”？为什么不能只靠更好的检索解决它？
- 如果未来一个 doc_id 同时有两个 active 版本，仅靠 `status=active` 还够吗？
