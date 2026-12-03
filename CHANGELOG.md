# Changelog

本项目遵循 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/) 格式，版本号遵循语义化版本。

## [0.1.0] - 2026-12-03

### Added

- `a-skill check`：SKILL.md frontmatter 真 YAML 解析校验；name kebab-case 与目录名一致性、description 长度窗口、正文为空警告。
- 文件规则：`_`/`.` 前缀排除、`__pycache__`、备份/临时文件过滤；疑似密钥文件（`.env`、`*.pem`、`id_rsa` 等）error 级拦截。
- 3MB 上架大小限制，超限时列出最占体积的 5 个文件。
- `a-skill pack`：扁平 zip（根目录即 SKILL.md）、zip-slip 防护、Windows 路径分隔符归一、固定时间戳的可重现构建、sha256 manifest。
- 人类可读输出（TTY 颜色，支持 NO_COLOR）与 `--json` 结构化输出；`--strict` 将 warning 提升为失败。
- 39 个 vitest 用例；GitHub Actions 在 ubuntu/macOS/windows × Node 20/22 矩阵运行。
