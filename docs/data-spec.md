# shopfloor-rag 数据规范 v0.1（M0）

| 项目项 | 内容 |
|---|---|
| 版本 | v0.1 |
| 日期 | 2026-12-24 |
| 阶段 | M0 初始数据 |
| 内容 | 8 份合成文档 + 2 张结构化表 + 10 个初始问题 |
| 关联 | [项目任务书](任务书.md)、[RAG 学习笔记 00](notes/00-rag-mental-model.md)、[M0 数据划分笔记](notes/01-m0-data-and-eval-split.md) |

## 1. 目的

这份规范定义 M0 阶段的数据格式、文档版本规则、问题标注格式和校验标准。M1 的解析、切分、embedding 和检索都将以这里的数据为基础。

M0 的目标不是造一个“大而全”的知识库，而是用一个小而可控的数据集，覆盖版本、流程、无答案和工具调用等关键场景。

## 2. 合成数据声明

- 所有文档和数据表都由本项目生成，属于**合成数据**；
- 工厂名称“星桥电子（虚构）”、工厂代码 `FICT-SZ-01`、产线 `SMT-01`、设备 `SMT-A301` 和产品“X1 控制板”均为虚构；
- 文档中的参数、角色、时间、缺陷代码和维修记录均不来自任何真实企业；
- 所有内容仅用于 RAG 学习、检索和评测，**不得用于真实生产、维修、质量或安全决策**；
- 不包含真实公司名称、客户信息、员工信息、内部编号、联系方式或商业数据。

## 3. 场景实体

| 项目 | 值 |
|---|---|
| 工厂 | 星桥电子（虚构）华南一厂 |
| 工厂代码 | `FICT-SZ-01` |
| 产线 | `SMT-01` |
| 设备 | `SMT-A301` 高速贴片机 |
| 产品 | X1 控制板 |
| 主要角色 | 操作员、设备技术员、设备工程师、工艺工程师、质量工程师、质量经理 |
| 数据时间基准 | 2026-12-24 |

## 4. 目录结构

```text
data/
├─ docs/
│  ├─ MAN-SMT-A301_设备操作与保养手册_v3.2.md
│  ├─ SOP-EQ-001_吸嘴更换操作规范_v1.1_archived.md
│  ├─ SOP-EQ-001_吸嘴更换操作规范_v1.2_active.md
│  ├─ CN-2026-014_吸嘴更换规范变更通知.md
│  ├─ SOP-EQ-010_设备故障排查与升级规范_v1.0.md
│  ├─ SOP-QA-005_质量异常与不合格品处理流程_v2.0.md
│  ├─ FAQ-SMT-2026Q4_产线常见问题.md
│  └─ TRN-SMT-001_新员工SMT产线培训手册_v1.0.md
└─ tables/
   ├─ defect_codes.csv
   └─ repair_records.csv
eval/
└─ questions.jsonl
```

## 5. 文档元数据

每份 Markdown 文档使用 YAML frontmatter 保存元数据。必填字段：

| 字段 | 类型 | 说明 |
|---|---|---|
| `doc_id` | string | 文档编号；同一编号可对应多个版本 |
| `title` | string | 文档标题 |
| `type` | string | `equipment_manual` / `sop` / `change_notice` / `faq` / `training` |
| `plant` | string | 工厂代码 |
| `line` | string | 产线 |
| `equipment_model` | string | 设备型号 |
| `version` | string | 文档版本 |
| `effective_date` | date | 生效日期，格式 `YYYY-MM-DD` |
| `status` | string | `active` 或 `archived` |
| `owner` | string | 维护责任组 |
| `source` | string | 本项目统一为 `synthetic` |

可选字段：

- `supersedes`：本版本替代的版本；
- `superseded_by`：替代本版本的新版本；
- `obsolete_date`：作废日期；
- `issue_date`：通知发布日期；
- `related_docs`：关联文档。

版本唯一键为 `doc_id@version`，例如 `SOP-EQ-001@v1.2`。

## 6. 文档清单

| 文件 | doc_id | 版本 | 生效日 | 状态 | 用途 |
|---|---|---|---|---|---|
| `MAN-SMT-A301_设备操作与保养手册_v3.2.md` | `MAN-SMT-A301` | v3.2 | 2026-10-01 | active | 设备操作、安全、点检和保养背景 |
| `SOP-EQ-001_吸嘴更换操作规范_v1.1_archived.md` | `SOP-EQ-001` | v1.1 | 2025-11-15 | archived | 旧版 SOP，用于版本冲突和版本差异题 |
| `SOP-EQ-001_吸嘴更换操作规范_v1.2_active.md` | `SOP-EQ-001` | v1.2 | 2026-11-20 | active | 现行吸嘴更换规范，回答扭矩和检查要求 |
| `CN-2026-014_吸嘴更换规范变更通知.md` | `CN-2026-014` | v1.0 | 2026-11-20 | active | 版本切换依据：v1.1 作废、v1.2 生效及变更内容 |
| `SOP-EQ-010_设备故障排查与升级规范_v1.0.md` | `SOP-EQ-010` | v1.0 | 2026-09-01 | active | E-101、E-102、E-204 的现场步骤和升级对象 |
| `SOP-QA-005_质量异常与不合格品处理流程_v2.0.md` | `SOP-QA-005` | v2.0 | 2026-08-15 | active | 质量异常触发、停线、隔离、初步判定和升级 |
| `FAQ-SMT-2026Q4_产线常见问题.md` | `FAQ-SMT-2026Q4` | v1.0 | 2026-12-01 | active | 导航式 FAQ；只给文件入口，不重复关键数值 |
| `TRN-SMT-001_新员工SMT产线培训手册_v1.0.md` | `TRN-SMT-001` | v1.0 | 2026-07-01 | active | 角色、文件版本规则、安全与升级速查 |

## 7. 结构化表

### 7.1 `defect_codes.csv`

字段：

```text
code, category, severity, description, required_sop, owner, response_minutes
```

共 4 行。用于工具查询：给定缺陷代码，查询严重等级、对应 SOP、责任人和响应时限。

### 7.2 `repair_records.csv`

字段：

```text
record_id, equipment_id, line, date, alarm_code, fault_summary,
downtime_minutes, action, operator, status
```

共 11 行，日期覆盖 2026-12-01 至 2026-12-19。用于工具查询：按设备、日期范围和报警代码统计维修记录。

## 8. 切分与 chunk 元数据（供 M1 使用）

M1 切分时，每个 chunk 至少保留：

```text
chunk_id, doc_id, version, section_path, page, text, token_count, chunk_index
```

约定：

- 优先按 Markdown 标题层级切分；
- chunk 应携带 `doc_id@version` 和章节路径；
- 表格尽量作为整体保留，不把一行拆成多个 chunk；
- 版本和状态元数据从文档 frontmatter 继承；
- 旧版本 v1.1 必须保留在索引中，但默认查询只取 active；
- 版本对比类问题才允许显式检索 archived 文档。

## 9. 版本规则

1. 现场“当前怎么做”类问题默认只取 `status=active` 且 `effective_date <= 查询日期` 的版本。
2. 历史、作废、版本差异类问题可以显式包含 archived 文档。
3. 同一 `doc_id` 的新旧版本不得在默认上下文里同时出现。
4. 变更通知 `CN-2026-014` 是 v1.1 → v1.2 切换的依据。
5. 若未来发现两个 active 文档对同一事实给出不同结论，应暴露冲突，不得静默选择一个。

## 10. 问题标注规范

`eval/questions.jsonl` 每行一个 JSON 对象，字段：

| 字段 | 类型 | 说明 |
|---|---|---|
| `id` | string | 问题编号 |
| `question` | string | 用户问题 |
| `type` | string | 问题类型 |
| `expected_docs` | string[] | 回答所需或可接受的金标文档 |
| `expected_sections` | string[] | 金标章节或表格行 |
| `answer_points` | string[] | 答案要点 |
| `should_answer` | boolean | 是否应该回答 |
| `requires_tool` | boolean | 是否需要调用工具 |
| `tool_name` | string \| null | 预期工具名 |
| `split` | string | `dev` 或 `holdout` |
| `difficulty` | string | `easy` / `medium` / `hard` |
| `notes` | string | 备注 |

章节引用格式：`doc_id@version#section`；表格行使用 `table.csv#row:key` 或筛选条件。

## 11. 初始问题分布

共 10 题：

- `dev`：7 题；
- `holdout`：3 题（q003、q008、q010）。

类型分布：

- 单跳事实 1 题；
- 版本 1 题；
- 版本差异 1 题；
- 流程 2 题；
- 质量异常 1 题；
- 无答案 2 题；
- 多跳工具 1 题；
- 工具查询 1 题。

后续扩展到 20–25 题时，优先补充多跳、版本冲突、工具参数错误和 prompt injection 场景。

## 12. M0 校验清单

- [x] 8 份 Markdown 文档全部包含 YAML frontmatter；
- [x] 至少有 1 组同文档的 active/archived 版本对；
- [x] 有 1 份变更通知说明版本切换；
- [x] 2 张 CSV 表字段明确、行数可核对；
- [x] 10 个问题全部写入 `eval/questions.jsonl`；
- [x] 问题覆盖版本、流程、无答案和工具；
- [x] q007、q008 在资料中确实没有答案；
- [x] q010 的日期范围统计结果为 4 条；
- [x] 没有真实公司、客户或员工信息；
- [x] 没有真实 API key 或其他凭据。

## 13. 待定项与 M1 入口

待定：

- 具体 BGE 模型（先 `bge-small-zh-v1.5`，必要时再评估 BGE-M3）；
- BM25 使用 MiniSearch 还是 SQLite FTS5；
- Qdrant 本地启动方式；
- rerank 方案；
- 是否加入更多版本的文档。

M1 入口：

1. 读取这 8 份文档的 frontmatter；
2. 按标题层级切分；
3. 本地 BGE embedding；
4. 先用内存 cosine 实现检索；
5. 构造证据上下文，生成带引用的回答；
6. 用 dev 集的 7 个问题跑第一版基线；holdout 3 题保持冻结。

M1 是第一版 naive baseline：不实现版本过滤、BM25、rerank、工具和 UI。

## 14. 版本记录

| 版本 | 日期 | 说明 |
|---|---|---|
| v0.1 | 2026-12-24 | M0 初始数据；8 份文档、2 张表、10 个问题 |
