import type { CheckResult, Issue, Severity } from "./types.js";

const useColor = process.stdout.isTTY === true && process.env.NO_COLOR === undefined;

function paint(text: string, code: number): string {
  return useColor ? `[${code}m${text}[0m` : text;
}

export const red = (t: string): string => paint(t, 31);
export const yellow = (t: string): string => paint(t, 33);
export const gray = (t: string): string => paint(t, 90);
export const green = (t: string): string => paint(t, 32);
export const bold = (t: string): string => paint(t, 1);

const LABEL: Record<Severity, string> = {
  error: "✗",
  warning: "⚠",
  info: "·",
};

export function formatIssue(i: Issue): string {
  const head =
    i.severity === "error"
      ? red(`${LABEL.error} ${i.code}`)
      : i.severity === "warning"
        ? yellow(`${LABEL.warning} ${i.code}`)
        : gray(`${LABEL.info} ${i.code}`);
  const file = i.file ? gray(` [${i.file}]`) : "";
  const hint = i.hint ? `\n    ${gray(`→ ${i.hint}`)}` : "";
  return `  ${head} ${i.message}${file}${hint}`;
}

export function formatCheckResult(result: CheckResult): string {
  const lines: string[] = [];
  lines.push(bold(`a-skill check · ${result.dir}`));
  lines.push("");
  if (result.issues.length === 0) {
    lines.push(green("  ✓ 未发现问题"));
  } else {
    for (const i of result.issues) lines.push(formatIssue(i));
  }
  lines.push("");
  const errors = result.issues.filter((i) => i.severity === "error").length;
  const warnings = result.issues.filter((i) => i.severity === "warning").length;
  const summary = `${errors} error / ${warnings} warning · ${result.stats.files} 个文件，${(result.stats.bytes / 1024).toFixed(1)}KB，排除 ${result.stats.excluded} 个`;
  lines.push(result.ok ? green(summary) : red(summary));
  return lines.join("\n");
}

export function formatBytes(n: number): string {
  if (n >= 1024 * 1024) return `${(n / 1024 / 1024).toFixed(2)}MB`;
  return `${(n / 1024).toFixed(1)}KB`;
}
