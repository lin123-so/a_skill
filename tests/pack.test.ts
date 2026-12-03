import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { unzipSync } from "fflate";
import { afterEach, describe, expect, it } from "vitest";
import { isExcluded, normalizeZipPath } from "../src/collect.js";
import { PackError, packSkill } from "../src/pack.js";
import { cleanupTempDirs, makeTempDir, makeValidSkill, writeTree } from "./helpers.js";

afterEach(cleanupTempDirs);

describe("packSkill · 扁平结构与排除规则", () => {
  it("zip 根目录直接是 SKILL.md，不套外层目录；排除 _/. /__pycache__/*.bak", () => {
    const dir = makeValidSkill();
    writeTree(dir, {
      "_sample/x.txt": "x",
      ".git/config": "[core]",
      "scripts/__pycache__/a.pyc": "pyc",
      "scripts/old.bak": "old",
      "references/deep/note.md": "note",
    });
    const out = path.join(makeTempDir(), "out.zip");
    const result = packSkill(dir, { out });
    const entries = Object.keys(unzipSync(readFileSync(out))).sort();
    expect(entries).toEqual(["SKILL.md", "references/deep/note.md", "scripts/run.py"].sort());
    expect(entries.some((e) => e.startsWith("demo-skill/"))).toBe(false);
    expect(result.topLevel).toContain("SKILL.md");
    expect(result.rawBytes).toBeGreaterThan(0);
    expect(result.zipBytes).toBe(readFileSync(out).length);
  });

  it("确定性构建：同一目录两次打包字节一致", () => {
    const dir = makeValidSkill();
    const tmp = makeTempDir();
    const a = packSkill(dir, { out: path.join(tmp, "a.zip") });
    const b = packSkill(dir, { out: path.join(tmp, "b.zip") });
    expect(readFileSync(a.out).equals(readFileSync(b.out))).toBe(true);
  });

  it("超出大小限制 → PackError，消息含 top5 文件", () => {
    const dir = makeValidSkill();
    expect(() =>
      packSkill(dir, { out: path.join(makeTempDir(), "x.zip"), limitBytes: 16 }),
    ).toThrow(/超出大小限制[\s\S]*最占体积的 5 个文件/);
  });

  it("空目录 → PackError", () => {
    const dir = makeTempDir();
    expect(() => packSkill(dir, { out: path.join(dir, "x.zip") })).toThrow(PackError);
  });

  it("manifest 包含每个文件的 sha256", () => {
    const dir = makeValidSkill();
    const out = path.join(makeTempDir(), "out.zip");
    const result = packSkill(dir, { out });
    const expected = createHash("sha256")
      .update(readFileSync(path.join(dir, "SKILL.md")))
      .digest("hex");
    expect(result.manifest["SKILL.md"]).toBe(expected);
  });
});

describe("normalizeZipPath · zip-slip 防护与 Windows 路径归一", () => {
  it("Windows 反斜杠归一为正斜杠", () => {
    expect(normalizeZipPath("scripts\\sub\\a.txt")).toBe("scripts/sub/a.txt");
  });

  it("清理 . 与空段", () => {
    expect(normalizeZipPath("./a//./b.txt")).toBe("a/b.txt");
  });

  it("拒绝上级目录引用（zip-slip）", () => {
    expect(() => normalizeZipPath("../evil.txt")).toThrow(/zip-slip/);
    expect(() => normalizeZipPath("a/../../evil.txt")).toThrow(/zip-slip/);
    expect(() => normalizeZipPath("..\\evil.txt")).toThrow(/zip-slip/);
  });

  it("拒绝绝对路径与盘符路径", () => {
    expect(() => normalizeZipPath("/etc/passwd")).toThrow(/绝对路径/);
    expect(() => normalizeZipPath("C:\\evil.txt")).toThrow(/绝对路径/);
    expect(() => normalizeZipPath("D:/evil.txt")).toThrow(/绝对路径/);
  });

  it("空路径报错", () => {
    expect(() => normalizeZipPath("./")).toThrow(/非法/);
  });
});

describe("isExcluded", () => {
  it.each([
    ["_sample/a.txt", true],
    [".git/config", true],
    ["scripts/__pycache__/a.pyc", true],
    ["scripts/a.bak", true],
    ["node_modules/x/index.js", true],
    [".DS_Store", true],
    ["scripts/a.py", false],
    ["references/note.md", false],
    ["_private", true],
  ])("%s → %s", (rel, expected) => {
    expect(isExcluded(rel)).toBe(expected);
  });
});
