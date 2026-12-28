# 90 秒演示提纲

目标：用最短时间展示“检索 + rerank + 工具 + 拒答 + 最终评测”这条完整链路。

## 录制前

```powershell
cd "D:\Desktop\offering\独立RAG项目"
docker start qdrant
npm.cmd run demo
```

确认：

- `.env` 已填写自己的 DeepSeek API key；
- `npm run demo` 能正常输出；
- 终端里不出现 API key；
- 模型已缓存，避免首次下载占满时间。

## 90 秒节奏

### 0–10 秒：项目与问题

画面：终端或项目 README 顶部。

口播：

> 这是一个合成制造 SOP 的 RAG 学习项目。场景是 SMT 产线的设备与质量文档，重点不是搭一个大而全的系统，而是把检索、rerank、工具调用、引用和拒答这条链路走通。

### 10–25 秒：链路

画面：`README.md` 的链路部分或 `docs/evaluation-report.md` 的流程图。

口播：

> 链路是：版本过滤、jieba BM25 与 BGE 向量检索、RRF 融合、BGE reranker 取 top-6、只读工具路由、DeepSeek 生成，最后做引用校验。

### 25–45 秒：直接证据

运行：

```powershell
npm run retrieve -- "SMT-A301 更换吸嘴时，现行 SOP 要求的扭矩是多少？"
```

或直接看 `npm run demo` 的第一段。

口播：

> 现行答案必须是 SOP-EQ-001 v1.2 的 0.45 N·m。注意 rerank 把它排在第 6，所以 M4 必须保留 top-6；如果只用 top-5，就会丢掉直接 SOP 证据。

### 45–70 秒：工具多跳

继续看 demo 第二段。

口播：

> 第二个问题不是纯文档题。系统先调用 lookup_defect_code，查到 D-204 的 required_sop 是 SOP-QA-005，再把下一步检索限制到该 SOP，最后同时引用 defect_codes.csv 和 SOP-QA-005#3.2。

强调工具 trace 和两个来源。

### 70–82 秒：无答案拒答

继续看 demo 第三段。

口播：

> 问到制造商总部城市时，资料没有这个信息，系统明确拒答，不用常识补全。

### 82–90 秒：最终评测与限制

画面：`docs/evaluation-report.md` 的汇总结果。

口播：

> 最终 10 题的内容答案点都能对上，但 holdout 的 q010 暴露了维修记录工具的缺口：它不是 count_repair_records，也没有解析日期范围，所以严格工具契约只有 1/2。这个失败没有被掩盖，保留在评测报告里。下一步是补 count 工具、日期过滤和语义引用校验。

## 备用镜头

如果现场 API 延迟影响录制，可以：

- 预先运行一次 `npm run demo`，保留输出；
- 录屏时展示终端结果；
- 不展示 `.env`；
- 不现场调试网络。

## 不要展示

- `.env` 内容；
- 任何 API key；
- Git 历史中的临时调试信息；
- 未完成的 holdout 调参尝试。

## 收尾口播

> 这个项目现在最大的价值不是“所有题都过”，而是能清楚说明：排序为什么有效、工具为什么必须走、引用怎么校验，以及当前仍然失败在哪里。
