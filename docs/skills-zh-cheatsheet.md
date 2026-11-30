# 技能中文速查（auto-ime）

> 这些 `SKILL.md` 是写给 AI 看的操作说明，不是给你的课本。
> **你用中文提需求就行**，我来读规则、按流程执行。
> 你唯一需要记的，是第二节那 16 个「只能手动点名」的命令名。

---

## 一、说中文就能用（我会自己判断并调用）

| 你大概会这么说 | 我会用 |
|---|---|
| 先别写代码，我们把需求/方案想清楚 | brainstorming |
| 帮我审一下这次改动 / 这个分支 | code-review |
| 这段报错了 / 这个 bug 帮我查 | diagnosing-bugs、systematic-debugging |
| 这个模块设计得别扭，怎么改 | codebase-design |
| 给我写个实施计划 | writing-plans |
| 先写测试 / 测试驱动 | tdd、test-driven-development |
| 这活能不能合了 / 帮我收尾 | finishing-a-development-branch、verification-before-completion |
| 把这堆东西改写成人话 | humanizer |
| 做份表格 / PPT / Word | office-xlsx、office-pptx、office-docx |
| 帮我把这几个任务并行干 | dispatching-parallel-agents、subagent-driven-development |
| 查一下某个库怎么用 | context7 |
| 新建一个技能 / 改技能 | writing-skills、manage-skills |

## 二、必须你自己输入 `/命令` 的 16 个

原因是它们的配置里写了 `disable-model-invocation: true`——只认你手动点名，我无权自动调用。

### 0. 一次性配置（先跑这个，其它才顺）
| 命令 | 中文说明 |
|---|---|
| `/setup-matt-pocock-skills` | 给仓库配好 issue 追踪方式、triage 标签词表、术语表和 ADR 目录。**本仓库还没配过**，想用后面那套流水线要先跑它 |

### 1. 想清楚做什么
| 命令 | 中文说明 | 什么时候用 |
|---|---|---|
| `/ask-matt` | 技能路由器 | 不知道该用哪个时，先问它 |
| `/grill-me` | 反复盘问你的方案，把漏洞逼出来 | 有个想法但不踏实 |
| `/grill-with-docs` | 同上，边盘问边产出 ADR 和术语表 | 想法要沉淀成文档 |
| `/to-questionnaire` | 把答不了的问题做成问卷，给别人填 | 需要领导/同事拍板 |
| `/wait-what` | 我没听懂，用简化语言重讲一遍 | 回复太绕的时候 |

### 2. 变成可执行的活
| 命令 | 中文说明 |
|---|---|
| `/to-spec` | 把当前对话直接总结成规格文档，发到 issue 追踪器 |
| `/to-tickets` | 把规格/计划拆成一组带依赖关系的工单 |
| `/wayfinder` | 超大工程（一个会话装不下）拆成决策工单地图，逐个攻破 |
| `/triage` | 让 issue 和外部 PR 走分类→验证→写简报的流程 |

### 3. 动手实现
| 命令 | 中文说明 |
|---|---|
| `/implement` | 按规格或工单实施 |
| `/implement-spec` | `/to-spec` + `/to-tickets` 的产物落地：按依赖图并发派子 agent，最后合到一条分支 |
| `/improve-codebase-architecture` | 扫描代码库找可加深的模块，出 HTML 报告，你挑一个再盘问 |

### 4. 收尾与沉淀
| 命令 | 中文说明 |
|---|---|
| `/handoff` | 把当前对话压成交接文档，让新会话接着干 |
| `/retro` | 复盘这次会话，改进的是 AI 的工作环境（规则、检查、导航） |
| `/teach` | 在一个工作区里长期教你某个主题，带课程和进度记录 |

---

## 三、一条完整流水线长什么样

```
/setup-matt-pocock-skills      ← 一次性，先跑
        ↓
/grill-me  或  /grill-with-docs  ← 把想法问结实
        ↓
/to-spec                       ← 对话 → 规格
        ↓
/to-tickets                    ← 规格 → 带阻塞关系的工单
        ↓
/implement-spec                ← 工单 → 代码（并发子 agent）
        ↓
/retro                         ← 复盘，改环境，下一轮更顺
```

搞不清自己在哪一步，就 `/ask-matt` 问一句。

## 四、几个现实提醒

- `/to-spec`、`/to-tickets`、`/triage` 依赖 issue 追踪器配置，没跑过 `/setup-matt-pocock-skills` 会直接提示你先跑。
- 本仓库已有 `docs/adr`，配置时可以直接沿用。
- 不建议把技能正文翻译成中文再部署：那会让项目副本和中央库产生分叉（Skills Manager 会标成 diverged），后续更新会打架。要中文，看这份速查就够。
