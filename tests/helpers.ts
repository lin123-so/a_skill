import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";

const tempDirs: string[] = [];

export function makeTempDir(): string {
  const dir = mkdtempSync(path.join(os.tmpdir(), "askill-"));
  tempDirs.push(dir);
  return dir;
}

export function cleanupTempDirs(): void {
  for (const dir of tempDirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
}

export function writeTree(root: string, tree: Record<string, string | Buffer>): void {
  for (const [rel, content] of Object.entries(tree)) {
    const abs = path.join(root, rel);
    mkdirSync(path.dirname(abs), { recursive: true });
    writeFileSync(abs, content);
  }
}

export const VALID_DESCRIPTION = "一个用于测试的技能，描述足够长，覆盖做什么与何时触发。";

export function skillMd(
  name: string,
  description = VALID_DESCRIPTION,
  body = "\n# 用法\n\n正文。\n",
): string {
  return `---\nname: ${name}\ndescription: "${description}"\n---\n${body}`;
}

/** 生成一个合法技能目录，返回其路径（目录名与 name 一致）。 */
export function makeValidSkill(name = "demo-skill"): string {
  const parent = makeTempDir();
  const dir = path.join(parent, name);
  writeTree(dir, {
    "SKILL.md": skillMd(name),
    "scripts/run.py": "print('ok')\n",
  });
  return dir;
}
