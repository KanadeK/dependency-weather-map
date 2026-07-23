# Dependency Weather Map

[English](README.md)

[![CI](https://github.com/KanadeK/dependency-weather-map/actions/workflows/ci.yml/badge.svg)](https://github.com/KanadeK/dependency-weather-map/actions/workflows/ci.yml)
[![Security](https://github.com/KanadeK/dependency-weather-map/actions/workflows/security.yml/badge.svg)](https://github.com/KanadeK/dependency-weather-map/actions/workflows/security.yml)
[![Release](https://img.shields.io/github/v/release/KanadeK/dependency-weather-map)](https://github.com/KanadeK/dependency-weather-map/releases)
[![License: MIT](https://img.shields.io/badge/License-MIT-087d63.svg)](LICENSE)

**当前状态：v0.1.0**

Dependency Weather Map 把锁文件和可选的软件包元数据转换为可解释的依赖生态天气图。它展示活跃度、版本漂移、发布压力、关键路径、缺失证据和升级优先级，但不会给维护者个人打分。

![Dependency Weather Map 正在分析版本风暴样例](docs/assets/dependency-weather-map-desktop.png)

- **本地优先：** 浏览器分析不发出网络请求，也不会上传用户选择的文件。
- **可以解释：** 每种天气都有可见因子、不确定性和上游依赖路径。
- **可以带走：** 导出完整分析、CycloneDX 1.6 SBOM 和按优先级排序的升级计划。

## 最快开始

需要 Node.js 22.12 或更高版本。

```bash
git clone https://github.com/KanadeK/dependency-weather-map.git
cd dependency-weather-map
npm ci
npm run dev
```

打开终端打印的本地地址，选择三个离线场景之一即可使用。无需账号、Token 或托管服务。

同一套真实分析也可以通过 CLI 执行：

```bash
npm run cli -- analyze examples/version-storm/pnpm-lock.yaml \
  --metadata examples/version-storm/metadata.json \
  --clock 2026-07-23T00:00:00.000Z \
  --output demo-output/version-storm
```

```text
Analyzed 7 packages. rain conditions at 54.8 risk.
Wrote report artifacts to .../demo-output/version-storm
```

命令会生成 `analysis.json`、`sbom.cdx.json`、`upgrade-plan.json` 和 `report.html`。

> 隐私边界：锁文件可能暴露私有包名。浏览器分析只在设备上运行。只有明确传入 `--online`
> 后，CLI 才会访问网络。分析私有依赖图之前，请阅读[隐私与安全](docs/PRIVACY_AND_SECURITY.md)。

## 功能

### 输入

- npm `package-lock.json` v1 和 v3
- pnpm v6 和 v9 锁文件
- Python `requirements.txt` 和 `requirements.in`
- 可选的确定性元数据 fixture
- CLI 可选的 npm Registry 元数据和 GitHub 仓库活跃度

### 分析

通过 Zod 验证后，Graphology 负责构建依赖图。每个软件包都会得到：

- 活跃度和发布节奏信号；
- 维护、陈旧、版本落后和发布压力因子；
- 图关键度和上游依赖数量；
- 由缺失字段推导的不确定性与置信度；
- 自身风险和向上游传播的暴露度；
- Clear、Breezy、Rain 或 Storm 天气。

风险是项目规划启发式结果，不是漏洞结论，也不是对个人的评价。界面会展示公式，每个 JSON 分析结果也会记录公式。

| 天气   | 风险区间 | 含义                           |
| ------ | -------: | ------------------------------ |
| Clear  |   0-24.9 | 当前快照中的测量暴露度较低     |
| Breezy |  25-44.9 | 建议检查中心依赖和证据缺口     |
| Rain   |  45-69.9 | 应优先处理暴露的版本或维护变化 |
| Storm  |   70-100 | 综合暴露度高，需要尽快人工复核 |

### 输出

- 可交互的 D3 依赖天气图；
- 按优先级排序的上游关键路径；
- 逐因子的依赖检查器；
- 包含公式和缺失数据字段的分析 JSON；
- CycloneDX 1.6 SBOM JSON；
- 包含预计风险下降值的升级计划。

## Web 界面

浏览器应用自带三个合成且采用 MIT 许可的场景：

1. **Healthy harbor：** 版本较新、近期活跃、维护能力较分散。
2. **Single-point front：** 共享依赖把上游暴露集中到少数节点。
3. **Version storm：** 中心依赖同时出现主版本漂移和发布突增。

也可以选择支持的锁文件，并额外选择元数据 fixture。两个文件都只通过浏览器 File API
读取。使用鼠标、`Tab`、`Enter` 或空格选择图节点；下载按钮始终导出当前界面显示的分析。

复现仓库中的真实截图：

```bash
npm run demo:capture
```

脚本会启动真实 Vite 应用、选择 Version storm、确认页面没有错误，然后把桌面和移动端 PNG
写入 `docs/assets/`。

## CLI

```text
dependency-weather-map analyze <lockfile> [options]

--metadata <file>          读取确定性元数据 fixture
--output, -o <directory>  输出目录
--online                   明确允许访问 npm Registry
--github-token-env <name> 从指定环境变量读取 GitHub Token
--clock <ISO date>         固定分析时钟，便于复现
--stdout                   同时向标准输出打印完整分析 JSON
--help                     使用说明
--version                  版本
```

CLI 出错时返回非零退出码。文件错误只显示文件名，不暴露绝对目录；网络失败转为结构化警告；Token
值不会进入返回元数据或输出制品。

在线 npm 示例：

```bash
npm run cli -- analyze package-lock.json --online --output dependency-weather-report
```

GitHub 增强是可选功能，只处理元数据中已经发现的 GitHub 仓库 URL：

```bash
export DWM_GITHUB_TOKEN="your short-lived token"
npm run cli -- analyze package-lock.json \
  --online \
  --github-token-env DWM_GITHUB_TOKEN
```

请使用权限最小、有效期最短的 Token。不要把 Token 写进命令参数或 fixture。

## Library API

发布的 npm tarball 会独立暴露纯领域 API。它不会隐式访问网络，而且必须显式传入时钟：

```ts
import {
  analyzeSnapshot,
  createCycloneDxSbom,
  createUpgradePlan,
  parseLockfile,
} from 'dependency-weather-map';

const snapshot = parseLockfile('package-lock.json', lockfileText);
const analysis = analyzeSnapshot(snapshot, metadataByPackageId, {
  now: new Date('2026-07-23T00:00:00.000Z'),
});

const sbom = createCycloneDxSbom(analysis);
const plan = createUpgradePlan(analysis);
```

经过验证的输入和输出都带有 `schemaVersion`。不兼容的 schema 变化需要新的主版本。

## 真实可复现结果

固定的 Version storm 输入会得到以下当前结果：

| 结果           | 数值 |
| -------------- | ---: |
| 软件包         |    7 |
| 直接依赖       |    3 |
| 总体风险       | 54.8 |
| 天气           | Rain |
| 平均置信度     |  95% |
| 升级动作       |    7 |
| 主版本动作     |    5 |
| CycloneDX 组件 |    7 |

时钟和元数据快照是固定的，因此测试、CLI 输出、截图和文档使用相同数字。数据许可和场景细节请阅读[可复现样例](examples/README.md)。

## 架构

```text
锁文件 -> 解析器 + Zod 验证 -> 生态快照
元数据 -> 确定性或显式启用的适配器 -> 元数据映射
快照 + 元数据 + 时钟 -> 纯评分与图分析
分析 -> Web UI | HTML 报告 | JSON | CycloneDX | 升级计划
```

核心层不导入 React、浏览器 API、文件 I/O 或网络客户端。适配器把外部数据转换成核心类型，Web 和
CLI 调用同一套分析与导出函数。

模块边界、公式、传播算法、错误处理、复杂度和 schema 决策请阅读[架构说明](docs/ARCHITECTURE.md)。

## 开发与测试

```bash
npm ci
npm run format
npm run lint
npm run typecheck
npm run test:coverage
npm run test:e2e
npm run build
```

当前本地验收结果：

- 16 个文件中的 45 个 Vitest 测试；
- 6 条有实际状态变化的 Chromium E2E 路径；
- 总体行覆盖率 91.61%；
- 核心行覆盖率 95.77%；
- 图模块和评分模块行覆盖率 100%。

测试使用仓库内真实文件、临时目录、确定性本地 HTTP 服务、固定时钟和由测试进程管理的 Vite
服务，不依赖外部 API。

运行可复现性能探针：

```bash
npm run benchmark
npm run build
npm run benchmark:web
```

机器配置、图规模、生产预览耗时和解释请阅读[基准结果](docs/BENCHMARK.md)。

## 隐私与安全

- 浏览器输入只保留在内存中，不发起外部请求。
- Pages 只部署仓库自带的合成样例。
- CLI 在线适配器必须显式启用。
- GitHub 凭据从指定环境变量读取，只进入请求头。
- 外部仓库 URL 在导出前会移除用户信息、查询参数、片段和不支持的协议。
- 缺失证据会提高不确定性，不会被当作健康信号。
- 输出制品可能包含包名和版本，应按照源锁文件的敏感等级保护。

威胁模型、数据流、已测试控制和报告方式请阅读[隐私与安全](docs/PRIVACY_AND_SECURITY.md)和[安全策略](SECURITY.md)。

## 非目标与已知限制

Dependency Weather Map 不是：

- 漏洞数据库，也不能替代 OSV、Dependabot 或 SBOM 扫描器；
- 维护者信誉、身份或信任排名系统；
- 许可证合规引擎；
- 会执行安装脚本的软件包解析器；
- Registry 级监控服务；
- 升级安全性的证明。

v0.1.0 不查询 PyPI 元数据，不完整处理多工作区根节点和 peer dependency 冲突，也没有为超大图实现虚拟化。核心分析已在 1,000 个包上测试；交互地图面向适合人工复核的锁文件。

## 竞品差异

公开仓库抽样检索未发现同名且高度同构的活跃项目。这是范围明确的抽样结论，不是“全球唯一”承诺。

相邻项目通常聚焦于图绘制、Registry 级健康度、SBOM 治理或版本落后中的一项。本项目把范围收窄为本地优先、可解释的工作流，并增加缺失数据不确定性、上游风险传播、SBOM 与升级计划双输出。12
个仓库的抽样证据和日期见[竞品扫描](docs/COMPETITOR_SCAN.md)。

## 路线图

下一个小版本可能加入：

- requirements 输入的 PyPI 元数据增强；
- 能感知 workspace 的 npm 和 pnpm 根节点选择；
- 面向更大锁文件的图筛选和虚拟化；
- 经过 schema 验证的自定义评分配置；
- 不改变可解释核心的 SARIF 或 CI 策略输出。

安全修复和正确性回归优先于新增评分因子。

## 贡献

请先阅读[贡献指南](CONTRIBUTING.md)，从 `main` 创建专注的分支，并为真实成功和失败行为添加测试。领域行为属于 `src/core`，外部格式和 I/O 属于 `src/adapters`。

请勿贡献抓取的个人数据、凭据、维护者负面标签或无法解释的风险模型。

## FAQ

### Rain 代表软件包存在安全漏洞吗？

不代表。天气总结当前快照中的版本、活跃度、发布、关键度和不确定性信号。已知 CVE 和安全公告应查询漏洞数据库。

### 工具会给维护者打分吗？

不会。维护者总数可以作为项目层面的集中度信号，但工具不收集身份，也不会给个人贴标签。

### 可以处理私有软件包吗？

可以。离线浏览器分析可以解析包名而不上传。只有在可以接受把这些名称发给 npm Registry
时才启用在线增强，并妥善保护生成的报告。

### 为什么只上传锁文件后置信度很低？

工具已经知道依赖结构，但缺少发布和维护观察值。模型会把缺口表示为不确定性。可以添加 fixture
或明确使用 CLI 在线增强。

### 结果可以复现吗？

当锁文件、元数据和注入时钟相同时，结果可以复现。Registry 实时数据会变化，因此审计和测试应使用
`--clock` 和保存的 fixture。

### 为什么只返回八条关键路径？

分析会排序并限制人工复核列表，避免界面失去可操作性。完整节点、评分和边仍保留在
`analysis.json` 中。

## 许可证

[MIT](LICENSE)。合成样例和生成的截图采用相同许可证。
