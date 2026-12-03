import { parse } from "yaml";

export interface FrontmatterResult {
  /** 解析成功的 YAML 映射；失败时为 null。 */
  data: Record<string, unknown> | null;
  /** frontmatter 之后的正文。 */
  body: string;
  /** 缺失 / 未闭合 / 解析失败的原因。 */
  error?: string;
}

/**
 * 提取并真解析 SKILL.md 的 YAML frontmatter。
 * 字符合规 ≠ 语法合规：必须过 YAML 解析器，不能用正则猜。
 */
export function extractFrontmatter(text: string): FrontmatterResult {
  const normalized = text.replace(/^\uFEFF/, "");
  if (!normalized.startsWith("---")) {
    return { data: null, body: text, error: "文件必须以 frontmatter（--- 行）开头" };
  }
  const match = /^---\r?\n([\s\S]*?)\r?\n---[ \t]*(\r?\n|$)/.exec(normalized);
  if (!match) {
    return { data: null, body: text, error: "frontmatter 未正确闭合（需要一行独立的 ---）" };
  }
  const block = match[1] ?? "";
  const body = normalized.slice(match[0].length);
  try {
    const data: unknown = parse(block);
    if (data === null || data === undefined) {
      return { data: {}, body };
    }
    if (typeof data !== "object" || Array.isArray(data)) {
      return {
        data: null,
        body,
        error: "frontmatter 必须是 YAML 映射（key: value 形式），不能是数组或标量",
      };
    }
    return { data: data as Record<string, unknown>, body };
  } catch (e) {
    return {
      data: null,
      body,
      error: `YAML 解析失败: ${e instanceof Error ? e.message.split("\n")[0] : String(e)}`,
    };
  }
}
