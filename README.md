# shopfloor-rag

制造现场 SOP 证据助手 —— 个人 RAG 学习项目。

> 当前阶段：**M1 进行中**：项目骨架、frontmatter 解析、标题感知切分、本地 BGE embedding、内存 cosine 检索和 DeepSeek 生成代码已完成；生成代码的 mock 测试通过，等待真实 API key 验证。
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
- 1 份项目任务书、1 份数据规范、2 篇学习笔记；
- M1 代码：TypeScript 骨架、frontmatter 解析、标题感知切分、ingest 测试、本地 BGE embedding、内存 cosine 检索、证据上下文、DeepSeek 客户端和 `ask` CLI。

## 文档

- [项目任务书](docs/任务书.md)
- [数据规范](docs/data-spec.md)
- [RAG 学习笔记 00](docs/notes/00-rag-mental-model.md)
- [RAG 学习笔记 01：M0 数据划分与评测边界](docs/notes/01-m0-data-and-eval-split.md)
- [初始问题集](eval/questions.jsonl)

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
- [x] BGE tokenizer 长度检查：53 个 chunk，最大 345 tokens（< 512）
- [x] 内存 cosine 向量检索（top-5）
- [ ] DeepSeek 生成与引用（代码和 mock 测试已完成，等待真实 API key 验证）
- [ ] dev 7 题基线

## 运行

```powershell
npm install
npm run typecheck
npm run chunks
npm test
npm run retrieve -- "SMT-A301 更换吸嘴时，现行 SOP 要求的扭矩是多少？"
npm run ask -- "SMT-A301 更换吸嘴时，现行 SOP 要求的扭矩是多少？"
```

`npm run ask` 需要 DeepSeek API key。请复制 `.env.example` 为 `.env`（本地已有一个 `.env` 模板），填写：

```dotenv
DEEPSEEK_API_KEY=你的key
DEEPSEEK_BASE_URL=https://api.deepseek.com
DEEPSEEK_MODEL=deepseek-flash
```

`.env` 已被 Git 忽略，不要提交它，也不要把 key 发到聊天、截图或日志里。当前 DSH 执行环境访问外网受限；真实 API 调用请在能访问 DeepSeek 的普通终端里运行。

M1 检索基线暂不做版本过滤，因此同一问题可能同时召回 `SOP-EQ-001@v1.1` 和 `v1.2`；这是 M2 要修复的已知问题。

首次运行 `npm run spike:bge` 会下载本地 BGE 模型到 `models/`（已被 Git 忽略），需要能访问 Hugging Face 或镜像：

```powershell
npm run spike:bge
```

如果 Hugging Face 不可达，可在 `.env` 或终端设置 `HF_ENDPOINT` 指向可用镜像。

## 下一步

填入 DeepSeek API key 后，先用一个问题验证 `npm run ask` 能返回带引用的答案；验证通过后用 dev 7 题跑第一版基线。holdout 3 题继续保持冻结。

## 安全

- 不提交 API key；
- `.env` 已在 `.gitignore` 中排除；
- 仓库只保留 `.env.example`；
- 日志、截图和演示中也不出现 key。

## License

待确定。计划代码使用 MIT，合成数据使用 CC BY 4.0，最终以仓库中的正式许可证为准。
