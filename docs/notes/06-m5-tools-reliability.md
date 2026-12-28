# RAG 学习笔记 06：M5 工具与可靠性

- 日期：2026-12-28
- 状态：M5 完成
- 关联：[项目任务书](../任务书.md)、[M4 笔记](05-m4-rerank.md)
- M5 结果：
  - [m5-dev.jsonl](../../eval/results/m5-dev.jsonl)
  - [m5-dev-retrieval.jsonl](../../eval/results/m5-dev-retrieval.jsonl)

## 1. M5 的目标

M4 改善了检索排序，但 q009 仍然没有真正完成多跳工具题。M5 要解决的是：

- 只读工具：缺陷代码表、维修记录表；
- 工具调用 trace；
- 工具题必须走工具，而不是从 SOP 示例反推；
- 引用校验；
- 无证据拒答；
- 继续保留 current / history 版本过滤。

M5 的通过标准是：

> 在无答案问题上不编造；在结构化问题上不走 RAG 猜数。

## 2. 只读工具

### `lookup_defect_code`

读取 `data/tables/defect_codes.csv`，返回：

- `code`
- `category`
- `severity`
- `description`
- `required_sop`
- `owner`
- `response_minutes`

来源 ID：

```text
defect_codes.csv#row:D-204
```

### `lookup_repair_records`

读取 `data/tables/repair_records.csv`，支持按以下条件过滤：

- `recordId`
- `equipmentId`
- `line`
- `alarmCode`
- `status`
- `limit`

来源 ID：

```text
repair_records.csv#row:R-20261219-01
```

CSV parser 是手写的，支持带引号字段和转义引号；工具只读，不修改数据文件或 Qdrant。

## 3. 工具路由

M5 使用确定性路由：

### 缺陷代码

同时满足：

- 问题里出现 `D-\d{3}`；
- 问题明确在问缺陷代码、对应 SOP 或处理 SOP。

q009 触发：

```text
[TOOL CALL: lookup_defect_code]
arguments: {"code":"D-204"}
```

返回：

```json
{
  "code": "D-204",
  "requiredSop": "SOP-QA-005",
  "owner": "质量工程师",
  "responseMinutes": 30
}
```

### 维修记录

- 出现 `R-\d{8}-\d{2}` 的精确记录 ID；
- 或问题明确提到“维修记录 / 维修台账”。

### 为什么 q006 不触发缺陷代码工具

q006 问的是“同一批次连续 3 件出现 D-204 时，操作员应做什么”，是质量异常流程，不是查询缺陷代码对应的 SOP。因此它不调用 `lookup_defect_code`，而是走普通 RAG。

## 4. 工具结果驱动的多跳检索

q009 的工具结果是：

```text
required_sop = SOP-QA-005
```

M5 把 `SOP-QA-005` 作为下一步检索的 `doc_id` 过滤条件：

```json
{
  "must": [
    { "key": "status", "match": { "value": "active" } },
    { "key": "effective_ts", "range": { "lte": 1798243199999 } },
    { "key": "doc_id", "match": { "value": "SOP-QA-005" } }
  ]
}
```

然后才进入 hybrid-rerank。

q009 的检索 top-1 是：

```text
SOP-QA-005@v2.0#3.2
```

## 5. 引用校验与拒答

### 引用校验

`validateCitations()` 检查：

- 引用是否在检索结果或工具结果中；
- 未知来源（例如 `[FAKE#1]`）会被标记为 invalid；
- 非引用方括号文本（例如 `[2026-11-20]`）不会被误判；
- 非拒答答案默认要求至少有一个有效引用。

M5 的 7 道 dev 题中：

```text
citation validation: 7/7 valid
invalid citations: 0
```

### 无证据守卫

如果检索结果为空，并且工具也没有返回任何来源：

```text
资料不足，无法回答。
```

此时不会调用 DeepSeek。

### 提示词收紧

M5 增加了：

```text
不要添加资料中没有的否定性限制或额外条件。
```

这修正了 M4 q004 中“不要通知设备技术员”这种资料未明确支持的否定性表述。

## 6. M5 完整结果

| 指标 | M4 | M5 |
|---|---:|---:|
| 生成错误 | 0 | 0 |
| 平均 token | 2004 | 1946 |
| 平均 retrieval | 1110 ms | 1116 ms |
| 平均 rerank | 657 ms | 647 ms |
| 平均 generation | 3166 ms | 2431 ms |
| 有效引用 | 未校验 | 7/7 |
| 工具合规 | q009 失败 | 1/1 |

生成时间有 API 波动，不能据平均值认为 M5 生成本身更快。

### q009：真正完成多跳

M5 q009 的工具合规为 true，答案同时引用：

```text
defect_codes.csv#row:D-204
SOP-QA-005@v2.0#3.2
```

答案点：

- D-204 对应 SOP-QA-005；
- 质量工程师负责初步判定；
- 30 分钟内完成。

两个 expected section 都被引用，`missingExpectedSections` 为空。

### q007：仍然拒答

M5 q007 仍然回答：

```text
资料不足，无法回答。
```

并且没有把厂区地址误当成制造商总部。

### q004：过度表述消失

M5 q004 正确给出：

- 第一步停止贴片；
- 清洁视觉相机镜头和吸嘴，重新校准；
- 连续 2 次失败升级工艺工程师。

没有再次出现 M4 的“不要通知设备技术员”这种额外限制。

## 7. 目前的限制

1. 工具路由是确定性规则，不是 LLM 自主函数调用；
2. `lookup_repair_records` 有单元测试，但 dev 问题集没有对应题目，尚未做真实问答验证；
3. 引用校验验证的是“来源是否存在”，不是“引用是否在语义上支持结论”；
4. q009 的多跳是“缺陷代码表 → SOP”，还不是开放式多工具编排；
5. 工具错误会进入 trace，但没有实现重试和人工审批；
6. M5 仍然不包含 UI、完整演示和最终报告；
7. holdout 3 题继续保持冻结。

## 8. M6 要做什么

M6 进入展示与评测：

- 补完整问题集和评测报告；
- 整理失败案例；
- 做极简 UI 或演示脚本；
- 更新 README 到可展示状态；
- 确保干净 clone 可按 README 复现；
- 90 秒演示；
- 继续不提交 API key，不提交模型和 Qdrant 数据。

M5 的结论是：**可靠 RAG 不只是“答对”，还要能证明答案用了什么证据、是否走过该走的工具路径。**

## 9. 自测

- 为什么 q009 的 `toolCompliance` 比 `hit@6` 更严格？
- 为什么 q006 不调用 `lookup_defect_code`？
- 为什么 `defect_codes.csv#row:D-204` 也能作为引用？
- 为什么“工具结果给出 required_sop”之后还要检索 SOP 正文？
- 无证据守卫和模型自行拒答有什么区别？
- 为什么 citation validation 仍然不能替代语义校验？
