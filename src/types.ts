/** 问题严重级别：error 阻断发布，warning 需人工确认，info 仅提示。 */
export type Severity = "error" | "warning" | "info";

export interface Issue {
  /** 规则码，如 E101。E=错误 W=警告 I=提示。 */
  code: string;
  severity: Severity;
  message: string;
  /** 相关文件（相对技能目录，正斜杠）。 */
  file?: string;
  /** 修复建议。 */
  hint?: string;
}

export interface SkillStats {
  /** 可打包文件数（排除规则生效后）。 */
  files: number;
  /** 可打包文件的解压后总字节数。 */
  bytes: number;
  /** 被排除的文件数。 */
  excluded: number;
}

export interface CheckResult {
  dir: string;
  /** 是否存在 error 级问题。 */
  ok: boolean;
  issues: Issue[];
  stats: SkillStats;
}

export interface PackResult {
  out: string;
  files: number;
  /** 解压后总字节数。 */
  rawBytes: number;
  /** zip 文件字节数。 */
  zipBytes: number;
  /** zip 内顶层条目。 */
  topLevel: string[];
  /** 每个打包文件的 sha256（相对路径 -> hex）。 */
  manifest: Record<string, string>;
}

/** 校验时识别的 frontmatter 标准字段与常见市场扩展字段。 */
export const KNOWN_FIELDS: ReadonlySet<string> = new Set([
  // Agent Skills 规范字段
  "name",
  "description",
  "license",
  "allowed-tools",
  "metadata",
  "compatibility",
  // 常见市场 / 平台扩展字段（不强制，但不算未知）
  "version",
  "author",
  "homepage",
  "repository",
  "tags",
  "category",
  "icon",
  "display_name",
  "display_name_en",
  "description_zh",
  "description_en",
  "agent_created",
  "readme_when",
]);
