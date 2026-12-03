# a_skill

> **Agent 技能的 lint 与打包工具** —— 一条命令检查 SKILL.md 规范，生成符合技能市场上架要求的扁平 zip。
>
> Lint & pack Agent Skills: validate SKILL.md frontmatter, then build a flat, reproducible, marketplace-ready zip.

[![CI](https://github.com/lin123-so/a_skill/actions/workflows/ci.yml/badge.svg)](https://github.com/lin123-so/a_skill/actions/workflows/ci.yml)
[![npm](https://img.shields.io/npm/v/a-skill)](https://www.npmjs.com/package/a-skill)
[![license](https://img.shields.io/badge/license-MIT-green)](LICENSE)

## 解决什么问题

上架一个 Agent 技能时，失败原因往往不是内容，而是工程细节：

- frontmatter 字符合规但 **YAML 语法不合规**（未闭合引号、错误缩进），到平台解析时才暴露；
- zip 多套了一层目录，平台解包后找不到 `SKILL.md`；
- `_sample/`、`__pycache__`、`.bak` 混进包里，或超过 **3MB** 上架限制；
- `.env`、私钥躺在技能目录里，被其他工具原样打包；
- Windows 上打出的 zip 条目是反斜杠路径，跨平台解包行为不一致。

`a-skill` 把这些散落的隐性规范变成**可执行、可测试的规则**，在上架前本地拦截。

## 安装与使用

```bash
# 免安装，直接使用（Node ≥ 18）
npx a-skill check ./my-skill
npx a-skill pack  ./my-skill -o dist/my-skill.zip

# 或全局安装
npm i -g a-skill
a-skill check ./my-skill
```

```text
$ a-skill check ./demo-skill
a-skill check · /path/demo-skill

  ✗ E104 name "demo" 与目录名 "demo-skill" 不一致 [SKILL.md]
    → 改名使其一致，或将目录重命名为技能名
  · I002 1 个文件按上架规则被排除（_*、.*、__pycache__、*.bak 等）

1 error / 0 warning · 2 个文件，1.2KB，排除 1 个
```

### 命令

| 命令 | 说明 |
| --- | --- |
| `a-skill check <dir> [--json] [--strict]` | 校验技能目录；`--strict` 时 warning 也返回非零 |
| `a-skill pack <dir> [-o out.zip] [--force] [--json] [--manifest [path]]` | 打包为扁平 zip；默认先跑 check，有 error 即中止 |

退出码：`0` 成功 / `1` 校验或打包失败 / `2` 用法错误。`--json` 输出结构化结果，可直接接入其他 CI。

## 规则集

| 码 | 级别 | 规则 |
| --- | --- | --- |
| E001 | error | 缺少 SKILL.md |
| E002 | error | frontmatter 缺失、未闭合或 YAML 解析失败（真解析，非正则猜测） |
| E101–E104 | error | name 必填、为字符串、kebab-case ≤64 字符、**与目录名一致** |
| E201–E203 | error | description 必填、为字符串、长度 20–1024 字符 |
| E301–E303 | error | 无可打包文件；解压后 >3MB；检测到疑似密钥（`.env`、`*.pem`、`id_rsa`…） |
| W301–W302 | warning | 单文件 >1MB；符号链接（不打包） |
| W401 | warning | frontmatter 之后正文为空 |
| I001–I002 | info | 未知扩展字段（不阻断）；被排除文件清单 |

各平台的 frontmatter 扩展字段（`display_name`、`description_zh`、`agent_created`…）只提示、不报错——**字符合规 ≠ 语法合规，字段陌生 ≠ 非法**。

## pack 的打包语义

- **扁平结构**：zip 根目录直接是 `SKILL.md`，不套外层技能目录；
- **排除规则**：任意路径段以 `_` 或 `.` 开头、`__pycache__`、`node_modules`、`*.bak/.tmp/.log/.swp/.pyc`；
- **大小限制**：解压后总大小 ≤3MB，超限时列出最占体积的 5 个文件；
- **zip-slip 防护**：拒绝绝对路径、盘符路径与 `..` 段；Windows 反斜杠统一归一为 `/`；
- **可重现构建**：文件排序 + 固定时间戳，同一目录重复打包字节一致；
- **完整性清单**：`--manifest` 输出每个文件的 sha256。

## 作为库使用

```ts
import { checkSkill, packSkill } from "a-skill";

const result = checkSkill("./my-skill");
if (result.ok) {
  const pack = packSkill("./my-skill", { out: "dist/my-skill.zip" });
  console.log(pack.zipBytes, pack.topLevel);
}
```

## 架构

```
src/
├── cli.ts          # 参数解析与命令分发（无框架，退出码语义明确）
├── check.ts        # 规则引擎：E/W/I 三级问题模型，规则元数据表 RULES
├── frontmatter.ts  # 真 YAML 解析（yaml 包），区分缺失/未闭合/语法错误
├── collect.ts      # 文件收集、排除规则、敏感文件识别、zip 路径归一与防护
├── pack.ts         # 确定性 zip 构建（fflate）与 sha256 manifest
└── report.ts       # 人类可读输出（TTY 颜色 + NO_COLOR 兼容）与 JSON 输出
```

设计取舍：**只依赖 `fflate` 与 `yaml`**。zip 与 YAML 是两个"自己写必然埋雷"的领域，交给成熟小库；其余（参数解析、规则引擎、报告）全部手写，保持依赖面最小。

## 开发

```bash
npm install
npm run lint         # biome
npm run check:types  # tsc strict + noUncheckedIndexedAccess + exactOptionalPropertyTypes
npm run build
npm test             # vitest，39 个用例
```

CI 在 **ubuntu / macOS / windows × Node 20 / 22** 矩阵上跑 lint、类型检查、构建与测试。Windows  runner 专门覆盖路径分隔符归一与跨平台打包一致性。

## 路线图

- **v0.1**（当前）：`check` + `pack`、JSON 输出、sha256 manifest
- **v0.2**：marketplace 元数据生成、多平台 frontmatter 适配（Claude Code / Codex / Cursor / WorkBuddy）
- **v0.3**：`a-skill preview` 本地渲染预览

## License

[MIT](LICENSE) © 2026 lin123-so
