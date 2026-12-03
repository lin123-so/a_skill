import { readdirSync, statSync } from "node:fs";
import path from "node:path";

/** 技能市场上架限制：解压后总大小 ≤ 3MB。 */
export const LIMIT_BYTES = 3 * 1024 * 1024;

export interface CollectedFile {
  abs: string;
  /** 相对技能目录的路径，保留平台分隔符；写入 zip 前必须过 normalizeZipPath。 */
  rel: string;
  size: number;
}

export interface CollectResult {
  files: CollectedFile[];
  /** 被排除规则过滤掉的文件（相对路径）。 */
  excluded: string[];
  /** 符号链接（不打包，需人工确认）。 */
  symlinks: string[];
}

const EXCLUDED_BASENAMES: ReadonlySet<string> = new Set([
  "__pycache__",
  "node_modules",
  "Thumbs.db",
  ".DS_Store",
]);
const EXCLUDED_SUFFIXES = [".bak", ".tmp", ".log", ".swp", ".pyc"];

/** 疑似密钥 / 本地配置文件：存在即 error，即便打包时被排除。 */
const SENSITIVE_PATTERNS: RegExp[] = [
  /(^|\/)\.env(\..+)?$/i,
  /(^|\/)id_rsa$/i,
  /(^|\/)credentials(\.json|\.ya?ml)?$/i,
  /\.(pem|p12|pfx|key)$/i,
];

export function isSensitive(rel: string): boolean {
  const unified = rel.replace(/\\/g, "/");
  return SENSITIVE_PATTERNS.some((p) => p.test(unified));
}

/**
 * 排除规则（与技能市场上架规范一致）：
 * 任意路径段以 _ 或 . 开头、__pycache__、node_modules、临时/日志/备份文件。
 */
export function isExcluded(rel: string): boolean {
  const parts = rel.split(/[\\/]/);
  for (const part of parts) {
    if (part === "") continue;
    if (part.startsWith("_") || part.startsWith(".")) return true;
    if (EXCLUDED_BASENAMES.has(part)) return true;
  }
  const base = parts[parts.length - 1] ?? "";
  return EXCLUDED_SUFFIXES.some((s) => base.toLowerCase().endsWith(s));
}

/**
 * 将任意平台的相对路径归一为 zip 正斜杠路径，并做 zip-slip 防护。
 * 绝对路径、盘符路径、.. 段一律拒绝。
 */
export function normalizeZipPath(rel: string): string {
  const unified = rel.replace(/\\/g, "/");
  if (unified.startsWith("/") || /^[A-Za-z]:\//.test(unified) || unified.startsWith("\\\\")) {
    throw new Error(`zip 条目不能使用绝对路径: ${rel}`);
  }
  const segments = unified.split("/");
  if (segments.some((s) => s === "..")) {
    throw new Error(`zip 条目包含上级目录引用（zip-slip 风险）: ${rel}`);
  }
  const cleaned = segments.filter((s) => s !== "" && s !== ".").join("/");
  if (cleaned === "") {
    throw new Error(`非法 zip 条目路径: ${rel}`);
  }
  return cleaned;
}

/** 递归收集可打包文件。结果按相对路径排序，保证后续构建确定性。 */
export function collectFiles(dir: string): CollectResult {
  const files: CollectedFile[] = [];
  const excluded: string[] = [];
  const symlinks: string[] = [];

  const walk = (current: string): void => {
    const entries = readdirSync(current, { withFileTypes: true }).sort((a, b) =>
      a.name.localeCompare(b.name, "en"),
    );
    for (const entry of entries) {
      const abs = path.join(current, entry.name);
      const rel = path.relative(dir, abs);
      if (entry.isSymbolicLink()) {
        symlinks.push(rel);
        continue;
      }
      if (isExcluded(rel)) {
        if (entry.isFile()) excluded.push(rel);
        continue;
      }
      if (entry.isDirectory()) {
        walk(abs);
        continue;
      }
      if (!entry.isFile()) continue;
      files.push({ abs, rel, size: statSync(abs).size });
    }
  };

  walk(dir);
  files.sort((a, b) => a.rel.localeCompare(b.rel, "en"));
  return { files, excluded, symlinks };
}
