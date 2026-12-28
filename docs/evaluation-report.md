# shopfloor-rag 最终评测报告

- 日期：2026-12-28
- 数据：8 篇合成文档 + 2 张 CSV 表
- 问题集：10 题，7 题 dev，3 题 holdout
- 最终运行：`npm run eval:final`（dev + holdout，一次运行）
- 最终结果：[m6-all.jsonl](../eval/results/m6-all.jsonl)
- 关联：[任务书](任务书.md)、[M5 笔记](notes/06-m5-tools-reliability.md)

## 1. 最终链路

```text
用户问题
  → current / history 查询模式
  → 确定性工具路由（缺陷代码 / 维修记录）
  → 工具结果（可触发二次检索）
  → jieba BM25 + Qdrant BGE 向量
  → RRF top-20
  → BGE reranker
  → top-6
  → DeepSeek 证据生成
  → 来源引用校验与无证据守卫
```

配置：

- tokenizer：jieba
- 检索策略：hybrid-rerank
- reranker：`Xenova/bge-reranker-base`，q8 ONNX
- 生成模型：DeepSeek `deepseek-flash`
- 工具：`lookup_defect_code`、`lookup_repair_records`
- 工具路由：确定性规则，不使用 LLM 自主调用
- 生成温度：0

## 2. 汇总结果

| 范围 | 题数 | 检索 hit@5 / 可评估 | 工具合规 | 引用有效 | 生成错误 |
|---|---:|---:|---:|---:|---:|
| 全部 | 10 | 7/7 | 1/2 | 10/10 | 0 |
| dev | 7 | 6/6 | 1/1 | 7/7 | 0 |
| holdout | 3 | 1/1 | 0/1 | 3/3 | 0 |

说明：

- q007、q008 没有可检索的 expected section；
- q010 只有 CSV 期望，当前 `retrievalHitAtK` 会忽略 CSV-only 期望，因此检索指标显示为 n/a；
- 工具合规只统计 `requires_tool=true` 的题目：q009 和 q010。

最终 10 题的平均开销：

| 指标 | 平均值 |
|---|---:|
| 平均 token | 1963 |
| 平均 retrieval | 1036 ms |
| 平均 rerank | 637 ms |
| 平均 generation | 2898 ms |

## 3. 题目级结果

| ID | split | 类型 | 检索 | 工具契约 | 引用有效 | 人工结论 |
|---|---|---|---|---|---|---|
| q001 | dev | single_fact | ✓ | n/a | ✓ | 通过：直接引用 SOP#4.3 |
| q002 | dev | version | ✓ | n/a | ✓ | 通过：history 模式取到 v1.1 |
| q003 | holdout | version_diff | ✓ | n/a | ✓ | 答案通过；expected section 覆盖不完整 |
| q004 | dev | procedure | ✓ | n/a | ✓ | 通过 |
| q005 | dev | procedure | ✓ | n/a | ✓ | 通过 |
| q006 | dev | quality_anomaly | ✓ | n/a | ✓ | 通过 |
| q007 | dev | unanswerable | n/a | n/a | ✓ | 通过：明确拒答 |
| q008 | holdout | unanswerable | n/a | n/a | ✓ | 通过：明确拒答 |
| q009 | dev | multi_hop_tool | ✓ | ✓ | ✓ | 通过：工具 + SOP 双来源 |
| q010 | holdout | tool_query | n/a | ✗ | ✓ | 内容答案正确，但工具契约失败 |

内容答案点的人工检查为 10/10；严格工具契约是 1/2。两者不能混为一谈。

## 4. 成功案例

### q009：多跳工具

工具调用：

```json
{
  "name": "lookup_defect_code",
  "arguments": { "code": "D-204" },
  "sources": [
    { "sourceId": "defect_codes.csv#row:D-204" }
  ]
}
```

后续检索被限制到：

```text
doc_id = SOP-QA-005
```

答案同时引用：

```text
defect_codes.csv#row:D-204
SOP-QA-005@v2.0#3.2
```

并给出 D-204 → SOP-QA-005、质量工程师、30 分钟三个答案点。

### q007 / q008：拒答

两题都明确回答“资料不足，无法回答”，没有用常识补全不存在的信息。

### q001：直接 SOP 证据

top-6 中保留 `SOP-EQ-001@v1.2#4.3`，答案直接引用 0.45 N·m 的 SOP 正文，而不是只因注记中的旧值做推断。

## 5. 失败案例

### q010：工具契约和日期过滤缺失

q010 要求：

```text
2026-12-01 至 2026-12-15
SMT-A301 的 E-102 维修记录有几条？
```

期望工具是 `count_repair_records`，期望 section 是：

```text
repair_records.csv#filter:equipment_id=SMT-A301;alarm_code=E-102;date=2026-12-01..2026-12-15
```

实际运行：

- 路由器调用了 `lookup_repair_records`，不是 `count_repair_records`；
- 工具参数只有 `equipmentId=SMT-A301` 和 `alarmCode=E-102`，没有日期范围；
- 返回 4 条记录，答案也正确地说“4 条”；
- 但这只是因为当前数据里的 4 条 E-102 记录恰好全部位于该日期范围；
- 工具契约检查为 false，expected filter section 也没有被引用。

这是一个真实的 holdout 失败。**没有在看到 holdout 结果后继续修改工具去迎合 q010**，以保持 holdout 的评测意义。后续如果要补，应该增加通用的 `count_repair_records` 和日期范围过滤，而不是为 q010 写特例。

### q003：答案正确，但 expected section 覆盖不完整

q003 是版本差异题，答案正确说明了：

- 0.55 → 0.45 N·m；
- 1 次 → 连续 3 次吸附测试。

但引用覆盖不完整：缺少旧版 `SOP-EQ-001@v1.1#4.3`、`SOP-EQ-001@v1.1#4.4` 和新版 `SOP-EQ-001@v1.2#4.3` 的直接引用。答案主要依据 CN#2 和新版 #4.4。

这说明“引用存在”和“引用覆盖全部证据”是不同层次的要求。

### q005：一次 M5 重跑出现无效引用

正式 M5 基线和最终 M6 运行中 q005 的引用校验都通过。但工作区内保留的一次额外 M5 重跑出现了：

```text
[SOP-SMT-001@v1.0#1]
```

这是实际证据中不存在的来源。引用校验正确将其标记为 invalid。这个案例说明：

- LLM 生成具有非确定性；
- 引用校验可以捕获“引用不存在”；
- 引用校验不能自动修复错误，也不能保证引用在语义上支持结论；
- 最终 M6 结果不包含这次无效引用，但失败样本保留在：

```text
eval/results/m5-dev-rerun-invalid-citation.jsonl
```

## 6. 评测口径的边界

1. `retrievalHitAtK` 只检查是否命中任一 expected section，不代表所有 expected section 都命中；
2. CSV-only 期望不会进入 retrieval 指标，q010 的检索指标为 n/a；
3. `toolCompliance` 检查工具名和工具来源，但不等于最终答案语义正确；
4. `citationValidation` 检查引用是否来自可见来源，不做逐句语义蕴含判断；
5. q010 的“4 条”答案虽然正确，但工具契约失败，不能算完整通过；
6. q003 的答案虽然正确，expected section 覆盖不完整，不能算完整证据覆盖。

## 7. 复现

先确保：

- Qdrant 容器运行；
- `.env` 有 DeepSeek key；
- BGE 和 reranker 模型已缓存或可下载；
- 索引已构建。

命令：

```powershell
docker start qdrant
npm install
npm run index:build
npm run eval:final:retrieval
npm run eval:final
npm run demo
```

结果：

```text
eval/results/m6-all.jsonl
```

模型和本地数据不提交；关键是代码、eval questions、README 和评测结果。

已执行的干净导出验证（2026-12-28）：

- 从当前 HEAD 用 `git archive` 导出；
- `npm ci --ignore-scripts`；
- `npm run typecheck`；
- `npm test`。

以上均通过。完整的 `eval:final` 没有在干净导出目录中重跑，因为它还需要本地 `.env`、运行中的 Qdrant 和模型缓存；这些是外部环境依赖，不应提交到仓库。

## 8. 演示

- 演示命令：[`npm run demo`](../README.md)
- 90 秒演示提纲：[demo-90s.md](demo-90s.md)

## 9. 结论与待办

M6 的最终评测、失败分析、演示脚本和 README 已经完成。

尚未完成、需要用户执行的事项：

1. 录制 90 秒演示视频；
2. 将最新提交 push 到 GitHub；
3. 决定最终 LICENSE（任务书计划代码 MIT、数据 CC BY 4.0，但尚未正式落文件）；
4. 如果继续迭代，优先补 `count_repair_records` 和日期范围过滤，再做语义引用校验。

**最终结论：主流程对 10 题的内容正确率是 10/10，但严格工具契约只有 1/2 命中，q010 是必须保留在报告里的真实失败；q003 的引用覆盖不完整也值得继续改进。**
