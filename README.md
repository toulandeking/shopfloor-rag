# shopfloor-rag

制造现场 SOP 证据助手 —— 个人 RAG 学习项目。

> 当前阶段：**M6 评测与演示材料已完成**（2026-12-28）；演示视频暂时不录制，待推送最新提交。
>
> 最终 10 题：内容答案点 10/10；严格工具契约 1/2（q010 holdout 失败）；引用有效 10/10；生成错误 0。详见[最终评测报告](docs/evaluation-report.md)。
>
> 仓库中的工厂、产线、设备、SOP、缺陷代码和维修记录均为**合成数据**，仅用于 RAG 学习与评测，不用于真实生产、维修、质量或安全决策。

## 目标

用一个窄而完整的制造现场 SOP 场景，走一遍 RAG 的核心链路：

- 文档解析、切分和元数据；
- 本地 BGE embedding 与向量检索；
- BM25 + 向量混合检索与 RRF；
- rerank；
- 引用、版本过滤和拒答；
- 只读工具调用；
- 评测与失败分析。

首要目标是学会 RAG，其次才是做出一个可展示的 GitHub 项目。

## 当前内容

- 8 份合成文档：设备手册、SOP、变更通知、FAQ、培训手册；
- 2 张结构化表：缺陷代码表、维修记录表；
- 10 个初始问题：7 个 dev、3 个 holdout；
- 1 份项目任务书、1 份数据规范、1 份最终评测报告、7 篇学习笔记；
- M1 代码：TypeScript 骨架、frontmatter 解析、标题感知切分、ingest 测试、本地 BGE embedding、内存 cosine 检索、证据上下文、DeepSeek 客户端、`ask` CLI 和 dev 基线 runner；
- M2 代码：Qdrant client、`index:build`、current/history 检索过滤、Qdrant 检索替换内存 cosine；结果与 M1 分开保存；
- M3 代码：默认 jieba tokenizer、BM25、vector/BM25/hybrid 策略和 RRF；保留 bigram 对照；
- M4 代码：本地 BGE reranker、`hybrid-rerank` 策略、RRF top-20 → rerank top-6；
- M5 代码：只读 CSV 工具（缺陷代码/维修记录）、工具路由与 trace、工具结果驱动的 doc-id 检索、引用校验、无证据守卫；
- M6 产物：全量 dev+holdout 评测、失败分析、CLI 演示脚本、90 秒演示提纲。

## 文档

- [项目任务书](docs/任务书.md)
- [最终评测报告](docs/evaluation-report.md)
- [90 秒演示提纲](docs/demo-90s.md)
- [数据规范](docs/data-spec.md)
- [RAG 学习笔记 00](docs/notes/00-rag-mental-model.md)
- [RAG 学习笔记 01：M0 数据划分与评测边界](docs/notes/01-m0-data-and-eval-split.md)
- [RAG 学习笔记 02：M1 最小 RAG 基线](docs/notes/02-m1-baseline.md)
- [初始问题集](eval/questions.jsonl)
- [M1 dev 基线结果](eval/results/m1-dev.jsonl)
- [M2 dev 检索结果](eval/results/m2-dev-retrieval.jsonl)
- [M2 dev 基线结果](eval/results/m2-dev.jsonl)
- [RAG 学习笔记 03：M2 Qdrant 与版本过滤](docs/notes/03-m2-qdrant-filter.md)
- [RAG 学习笔记 04：M3 混合检索与 RRF](docs/notes/04-m3-hybrid-retrieval.md)
- [RAG 学习笔记 05：M4 重排](docs/notes/05-m4-rerank.md)
- [RAG 学习笔记 06：M5 工具与可靠性](docs/notes/06-m5-tools-reliability.md)
- [M3 dev 向量检索结果](eval/results/m3-vector-dev-retrieval.jsonl)
- [M3 jieba hybrid 检索结果](eval/results/m3-dev-retrieval.jsonl)
- [M3 jieba BM25 检索结果](eval/results/m3-bm25-dev-retrieval.jsonl)
- [M3 jieba 完整生成结果](eval/results/m3-dev.jsonl)
- [M3 bigram 完整生成对照](eval/results/m3-bigram-dev.jsonl)
- [M3 bigram hybrid 检索对照](eval/results/m3-bigram-dev-retrieval.jsonl)
- [M3 bigram BM25 检索对照](eval/results/m3-bigram-bm25-dev-retrieval.jsonl)
- [M4 dev hybrid-rerank 检索结果](eval/results/m4-dev-retrieval.jsonl)
- [M4 dev 完整生成结果](eval/results/m4-dev.jsonl)
- [M3 hybrid top-6 检索对照](eval/results/m3-top6-dev-retrieval.jsonl)
- [M5 dev 检索与工具结果](eval/results/m5-dev-retrieval.jsonl)
- [M5 dev 完整生成结果](eval/results/m5-dev.jsonl)
- [M5 一次重跑出现无效引用的失败样本](eval/results/m5-dev-rerun-invalid-citation.jsonl)
- [M6 全量 dev+holdout 评测结果](eval/results/m6-all.jsonl)
- [WSL / Docker / Qdrant 常用命令](docs/WSL_Docker_Qdrant_常用命令.txt)

## 数据说明

- 工厂“星桥电子（虚构）”、产线 `SMT-01`、设备 `SMT-A301` 均为虚构；
- 所有文档、参数、代码表和维修记录均为合成数据；
- 文档带版本、生效日期和状态，故意包含旧版 SOP、作废通知、无答案问题和工具题；
- 合成数据不包含任何公司或客户资料。

## M1 进度

- [x] Node.js + TypeScript 工程骨架
- [x] YAML frontmatter 解析与文档元数据校验
- [x] 标题感知切分，保留 `doc_id@version`、`section_path` 和章节编号
- [x] ingest 测试（Node 内置 `node:test`）
- [x] 本地 BGE 模型下载与加载（spike 已验证：512 维，cosine 0.8613）
- [x] BGE tokenizer 长度检查：53 个 chunk，最大 391 tokens（< 512）
- [x] 内存 cosine 向量检索（top-5）
- [x] DeepSeek 生成与引用（真实 API 验证通过；metadata 上下文修复已复跑确认）
- [x] dev 检索基线（retrieval-only：hit@5 = 5/6，q009 需要工具，预期未命中）
- [x] dev 7 题完整生成基线（6/7 人工检查通过；q009 需要工具，属于预期失败）
- [x] M1 实验记录

## M2 进度

- [x] 安装 `@qdrant/js-client-rest` 并连接本地 Qdrant
- [x] `npm run index:build`：8 篇文档、53 个 chunk、512 维写入 `shopfloor_chunks`
- [x] 创建 payload 索引：status、doc_id、version、equipment_model、line、effective_ts
- [x] current / history 检索与查询模式
- [x] Qdrant 检索替换内存 cosine，并保留 M1 结果
- [x] M2 dev 检索基线（hit@5 = 5/6）
- [x] M2 dev 完整生成基线（6/7 人工检查通过；q009 预期失败）
- [x] M2 实验记录

## M3 进度

- [x] 中文 bigram tokenizer + 技术 token
- [x] BM25 索引（进程内）
- [x] vector / bm25 / hybrid 策略
- [x] RRF 融合
- [x] M3 dev 检索基线：vector 5/6；bigram BM25 6/6、jieba BM25 5/6；bigram/jieba hybrid 均 5/6
- [x] M3 dev 完整生成基线（jieba 6/7；bigram 对照 6/7；q009 预期失败）
- [x] jieba tokenizer 与 bigram 检索对比
- [x] jieba 完整生成基线对比
- [x] 选定默认 tokenizer：jieba
- [x] M3 实验记录

## M4 进度

- [x] reranker spike：`Xenova/bge-reranker-base` 量化 ONNX 本地加载
- [x] `hybrid-rerank` 策略：hybrid RRF top-20 → reranker top-6
- [x] 检索结果与 rerank 字段记录：rerankScore、preRerankRank、rerankMs
- [x] M4 dev 检索基线（hit@6 = 6/6；q009 检索命中，但回答仍缺缺陷代码表工具）
- [x] M4 dev 完整生成基线（答案点 7/7；q009 未调用工具，严格工具合规 6/7；生成错误 0）
- [x] M4 实验记录

## M5 进度

- [x] 只读工具：`lookup_defect_code`、`lookup_repair_records`
- [x] 工具路由与工具调用 trace
- [x] 工具结果驱动的 doc-id 过滤（q009 进入 SOP-QA-005）
- [x] 引用校验：区分有效引用与未知来源
- [x] 无证据守卫：没有资料块和工具来源时直接拒答
- [x] M5 dev 检索基线（hit@5 / hit@6 均为 6/6；q009 tool compliance=true）
- [x] M5 dev 完整生成基线（工具合规 1/1；citation validation 7/7；q007 正确拒答）
- [x] M5 实验记录

## M6 进度

- [x] 全量 10 题 dev+holdout 评测（`m6-all.jsonl`）
- [x] 失败案例：q010 holdout 工具契约/日期过滤问题
- [x] 引用覆盖分析：q003 部分 expected section 未引用
- [x] 非确定性案例：一次 M5 重跑 q005 出现无效引用
- [x] CLI 演示脚本：`npm run demo`
- [x] 90 秒演示提纲
- [x] README 与复现说明
- [x] LICENSE：代码 MIT、合成数据与文档 CC BY 4.0
- [ ] 录制 90 秒演示视频（暂缓）
- [ ] 推送最新提交

## 运行

```powershell
docker start qdrant
npm install
# 如果受限环境的 npm 生命周期脚本失败，可改用：
# npm install --ignore-scripts
npm run typecheck
npm run chunks
npm run index:build
npm test
npm run retrieve -- "SMT-A301 更换吸嘴时，现行 SOP 要求的扭矩是多少？"
npm run ask -- "SMT-A301 更换吸嘴时，现行 SOP 要求的扭矩是多少？"
npm run eval:dev:retrieval
npm run eval:dev:retrieval:m4
npm run eval:dev:retrieval:m3:top6
npm run eval:dev:retrieval:vector
npm run eval:dev:retrieval:bm25
npm run eval:dev:retrieval:bigram
npm run eval:dev:retrieval:bigram:bm25
npm run eval:dev
npm run eval:final:retrieval
npm run eval:final
npm run demo
```

常用问答：

```powershell
# 现行 SOP 问题
npm run ask -- "SMT-A301 更换吸嘴时，现行 SOP 要求的扭矩是多少？"

# 历史版本问题
npm run ask -- --mode history "SOP-EQ-001 v1.1 现在是否仍然有效？"

# 工具多跳问题
npm run ask -- "缺陷代码 D-204 对应哪一份处理 SOP？"

# 只做检索、不调用 DeepSeek、不走工具路由
npm run retrieve -- "SMT-A301 更换吸嘴时，现行 SOP 要求的扭矩是多少？"
```

默认配置是：

```text
jieba + BM25 + Qdrant + RRF top-20 + BGE rerank top-6 + 工具路由
```

`ask` 默认会生成答案并打印工具 trace、引用校验结果；`retrieve` 只返回证据候选，适合调检索。

`npm run ask` 需要 DeepSeek API key。请复制 `.env.example` 为 `.env`（本地已有一个 `.env` 模板），填写：

```dotenv
DEEPSEEK_API_KEY=你的key
DEEPSEEK_BASE_URL=https://api.deepseek.com
DEEPSEEK_MODEL=deepseek-flash
```

`.env` 已被 Git 忽略，不要提交它，也不要把 key 发到聊天、截图或日志里。真实 API 调用需要一个能访问 DeepSeek 的环境；不同机器的网络条件可能不同。

M2 的 current 模式只检索 active 文档，history 模式才包含 archived；因此 q001 不再默认召回 v1.1，而 q002 仍能拿到历史证据。

首次运行 `npm run spike:bge` 会下载本地 BGE 模型到 `models/`（已被 Git 忽略），需要能访问 Hugging Face 或镜像：

```powershell
npm run spike:bge
```

如果 Hugging Face 不可达，可在 `.env` 或终端设置 `HF_ENDPOINT` 指向可用镜像。

## 下一步

1. 视频暂时暂缓；演示材料和 [90 秒演示提纲](docs/demo-90s.md) 已保留；
2. 将最新提交 push 到 GitHub；
3. 后续迭代优先补 `count_repair_records`、日期范围过滤和语义引用校验。

## 安全

- 不提交 API key；
- `.env` 已在 `.gitignore` 中排除；
- 仓库只保留 `.env.example`；
- 日志、截图和演示中也不出现 key。

## License

- 源代码（`src/`、`scripts/`、`tests/` 等）：MIT，见 [LICENSE](LICENSE)；
- 合成数据、问题集、评测结果和文档：CC BY 4.0，见 [LICENSE-DATA](LICENSE-DATA)。

仓库中只有合成数据，不含真实公司、客户、产线或维修记录。
