import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { run } from "../src/cli.js";
import {
  VALID_DESCRIPTION,
  cleanupTempDirs,
  makeTempDir,
  makeValidSkill,
  writeTree,
} from "./helpers.js";

afterEach(cleanupTempDirs);

function exec(argv: string[]): { code: number; stdout: string; stderr: string } {
  let stdout = "";
  let stderr = "";
  const code = run(argv, {
    out: (t) => {
      stdout += `${t}\n`;
    },
    err: (t) => {
      stderr += `${t}\n`;
    },
  });
  return { code, stdout, stderr };
}

describe("CLI · check", () => {
  it("合法技能退出码 0，--json 输出可解析", () => {
    const dir = makeValidSkill();
    const { code, stdout } = exec(["check", dir, "--json"]);
    expect(code).toBe(0);
    const parsed = JSON.parse(stdout);
    expect(parsed.ok).toBe(true);
    expect(parsed.stats.files).toBeGreaterThanOrEqual(2);
  });

  it("非法技能退出码 1", () => {
    const dir = makeTempDir();
    writeTree(dir, { "a.txt": "x" });
    expect(exec(["check", dir]).code).toBe(1);
  });

  it("--strict 时 warning 也导致失败", () => {
    const dir = makeValidSkill();
    writeTree(dir, {
      "SKILL.md": `---\nname: demo-skill\ndescription: "${VALID_DESCRIPTION}"\n---\n`,
    });
    expect(exec(["check", dir]).code).toBe(0);
    expect(exec(["check", dir, "--strict"]).code).toBe(1);
  });

  it("缺少目录参数 → 用法错误 2", () => {
    expect(exec(["check"]).code).toBe(2);
  });

  it("未知命令 → 2", () => {
    expect(exec(["frobnicate", "x"]).code).toBe(2);
  });
});

describe("CLI · pack", () => {
  it("校验失败默认中止；--force 可跳过", () => {
    const dir = makeTempDir();
    writeTree(dir, { "a.txt": "hello" });
    const out = path.join(makeTempDir(), "x.zip");
    expect(exec(["pack", dir, "-o", out]).code).toBe(1);
    expect(exec(["pack", dir, "-o", out, "--force"]).code).toBe(0);
  });

  it("成功打包并输出 manifest", () => {
    const dir = makeValidSkill();
    const tmp = makeTempDir();
    const out = path.join(tmp, "skill.zip");
    const { code, stdout } = exec([
      "pack",
      dir,
      "-o",
      out,
      "--json",
      "--manifest",
      path.join(tmp, "m.json"),
    ]);
    expect(code).toBe(0);
    const parsed = JSON.parse(stdout);
    expect(parsed.files).toBe(2);
    expect(parsed.topLevel).toContain("SKILL.md");
  });

  it("--version 输出 0.1.0", () => {
    const { code, stdout } = exec(["--version"]);
    expect(code).toBe(0);
    expect(stdout.trim()).toBe("0.1.0");
  });
});
