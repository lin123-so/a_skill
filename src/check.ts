import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { LIMIT_BYTES, collectFiles, isSensitive } from "./collect.js";
import { extractFrontmatter } from "./frontmatter.js";
import { type CheckResult, type Issue, KNOWN_FIELDS } from "./types.js";

/** 技能名规范：kebab-case，小写字母/数字/连字符，≤64 字符。 */
export const NAME_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;
export const NAME_MAX = 64;
export const DESCRIPTION_MIN = 20;
export const DESCRIPTION_MAX = 1024;
/** 单文件超过该值给出警告（默认 1MB）。 */
export const LARGE_FILE_BYTES = 1024 * 1024;

interface RuleMeta {
  code: string;
  severity: "error" | "warning" | "info";
  summary: string;
}

/** 规则元数据表：README 的规则文档以此为准。 */
export const RULES: readonly RuleMeta[] = [
  { code: "E001", severity: "error", summary: "缺少 SKILL.md" },
  { code: "E002", severity: "error", summary: "frontmatter 缺失、未闭合或 YAML 解析失败" },
  { code: "E101", severity: "error", summary: "缺少 name 字段" },
  { code: "E102", severity: "error", summary: "name 必须是字符串" },
  { code: "E103", severity: "error", summary: "name 必须是 kebab-case 且 ≤64 字符" },
  { code: "E104", severity: "error", summary: "name 与技能目录名不一致" },
  { code: "E201", severity: "error", summary: "缺少 description 字段" },
  { code: "E202", severity: "error", summary: "description 必须是字符串" },
  { code: "E203", severity: "error", summary: "description 长度须在 20–1024 字符之间" },
  { code: "E301", severity: "error", summary: "没有可打包文件" },
  { code: "E302", severity: "error", summary: "解压后总大小超过 3MB 上架限制" },
  { code: "E303", severity: "error", summary: "检测到疑似密钥 / 本地配置文件" },
  { code: "W301", severity: "warning", summary: "单文件超过 1MB" },
  { code: "W302", severity: "warning", summary: "存在符号链接（不会被打包）" },
  { code: "W401", severity: "warning", summary: "frontmatter 之后正文为空" },
  { code: "I001", severity: "info", summary: "未知 frontmatter 扩展字段" },
  { code: "I002", severity: "info", summary: "按上架规则被排除的文件" },
];

function issue(code: string, message: string, extra: { file?: string; hint?: string } = {}): Issue {
  const meta = RULES.find((r) => r.code === code);
  return {
    code,
    severity: meta?.severity ?? "error",
    message,
    ...(extra.file !== undefined ? { file: extra.file } : {}),
    ...(extra.hint !== undefined ? { hint: extra.hint } : {}),
  };
}

export function checkSkill(dir: string): CheckResult {
  const abs = path.resolve(dir);
  const issues: Issue[] = [];

  if (!existsSync(abs) || !statSync(abs).isDirectory()) {
    return {
      dir: abs,
      ok: false,
      issues: [
        {
          code: "E000",
          severity: "error",
          message: `目录不存在: ${abs}`,
        },
      ],
      stats: { files: 0, bytes: 0, excluded: 0 },
    };
  }

  const { files, excluded, symlinks } = collectFiles(abs);
  const totalBytes = files.reduce((n, f) => n + f.size, 0);

  // ---- SKILL.md 与 frontmatter ----
  const skillMd = path.join(abs, "SKILL.md");
  if (!existsSync(skillMd)) {
    issues.push(
      issue("E001", "缺少 SKILL.md", {
        hint: "在技能根目录创建 SKILL.md，并以 --- 开头的 frontmatter 声明 name 与 description",
      }),
    );
  } else {
    const text = readFileSync(skillMd, "utf8");
    const fm = extractFrontmatter(text);
    if (fm.error || fm.data === null) {
      issues.push(
        issue("E002", `frontmatter 无效: ${fm.error ?? "未知原因"}`, {
          file: "SKILL.md",
          hint: "frontmatter 需以 --- 行开始、独立 --- 行结束，且为合法 YAML 映射",
        }),
      );
    } else {
      const data = fm.data;
      // name
      if (data.name === undefined) {
        issues.push(issue("E101", "缺少必填字段 name", { file: "SKILL.md" }));
      } else if (typeof data.name !== "string") {
        issues.push(issue("E102", "name 必须是字符串", { file: "SKILL.md" }));
      } else {
        if (!NAME_PATTERN.test(data.name) || data.name.length > NAME_MAX) {
          issues.push(
            issue("E103", `name 不符合 kebab-case 规范: "${data.name}"`, {
              file: "SKILL.md",
              hint: "仅允许小写字母、数字与单个连字符，例如 news-digest",
            }),
          );
        }
        const dirName = path.basename(abs);
        if (data.name !== dirName) {
          issues.push(
            issue("E104", `name "${data.name}" 与目录名 "${dirName}" 不一致`, {
              file: "SKILL.md",
              hint: "改名使其一致，或将目录重命名为技能名",
            }),
          );
        }
      }
      // description
      if (data.description === undefined) {
        issues.push(issue("E201", "缺少必填字段 description", { file: "SKILL.md" }));
      } else if (typeof data.description !== "string") {
        issues.push(issue("E202", "description 必须是字符串", { file: "SKILL.md" }));
      } else if (
        data.description.trim().length < DESCRIPTION_MIN ||
        data.description.length > DESCRIPTION_MAX
      ) {
        issues.push(
          issue(
            "E203",
            `description 长度为 ${data.description.trim().length} 字符，要求在 ${DESCRIPTION_MIN}–${DESCRIPTION_MAX} 之间`,
            {
              file: "SKILL.md",
              hint: "写清「做什么 + 什么时候该被触发」，这是技能被发现的关键",
            },
          ),
        );
      }
      // 未知字段：仅提示，不扣分（各平台扩展字段合法存在）
      const unknown = Object.keys(data).filter((k) => !KNOWN_FIELDS.has(k));
      if (unknown.length > 0) {
        issues.push(
          issue("I001", `未知扩展字段: ${unknown.join(", ")}`, {
            file: "SKILL.md",
            hint: "扩展字段不阻断上架；若拼写错误请修正",
          }),
        );
      }
    }
    if (fm.body.trim().length === 0) {
      issues.push(
        issue("W401", "frontmatter 之后正文为空", {
          file: "SKILL.md",
          hint: "正文应包含使用说明与工作流程",
        }),
      );
    }
  }

  // ---- 文件与体积 ----
  if (files.length === 0) {
    issues.push(issue("E301", "没有可打包文件（全部被排除或目录为空）"));
  }
  if (totalBytes > LIMIT_BYTES) {
    const biggest = [...files].sort((a, b) => b.size - a.size).slice(0, 5);
    const detail = biggest
      .map((f) => `${(f.size / 1024).toFixed(1)}KB ${f.rel.replace(/\\/g, "/")}`)
      .join("; ");
    issues.push(
      issue("E302", `解压后总大小 ${(totalBytes / 1024 / 1024).toFixed(2)}MB，超过 3MB 上架限制`, {
        hint: `最占体积的 5 个文件: ${detail}`,
      }),
    );
  }
  for (const f of files) {
    if (f.size > LARGE_FILE_BYTES) {
      issues.push(
        issue("W301", `单文件 ${(f.size / 1024 / 1024).toFixed(2)}MB，建议精简`, {
          file: f.rel.replace(/\\/g, "/"),
        }),
      );
    }
  }
  for (const link of symlinks) {
    issues.push(
      issue("W302", `符号链接不会被打包: ${link.replace(/\\/g, "/")}`, {
        hint: "请将目标文件复制进技能目录",
      }),
    );
  }
  for (const f of [...files.map((x) => x.rel), ...excluded]) {
    if (isSensitive(f)) {
      issues.push(
        issue("E303", `检测到疑似密钥 / 本地配置文件: ${f.replace(/\\/g, "/")}`, {
          hint: "它已被排除在包外；请确认不应出现在技能目录中，避免经其他渠道泄露",
        }),
      );
    }
  }
  if (excluded.length > 0) {
    issues.push(
      issue("I002", `${excluded.length} 个文件按上架规则被排除（_*、.*、__pycache__、*.bak 等）`),
    );
  }

  return {
    dir: abs,
    ok: issues.every((i) => i.severity !== "error"),
    issues,
    stats: { files: files.length, bytes: totalBytes, excluded: excluded.length },
  };
}
