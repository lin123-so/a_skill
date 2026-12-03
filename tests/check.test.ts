import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { checkSkill } from "../src/check.js";
import {
  VALID_DESCRIPTION,
  cleanupTempDirs,
  makeTempDir,
  makeValidSkill,
  skillMd,
  writeTree,
} from "./helpers.js";

afterEach(cleanupTempDirs);

function codes(dir: string): string[] {
  return checkSkill(dir).issues.map((i) => i.code);
}

describe("checkSkill · 合法技能", () => {
  it("合法技能无 error，扩展字段不扣分", () => {
    const dir = makeValidSkill();
    writeTree(dir, {
      "SKILL.md": `---
name: demo-skill
version: 1.0.0
display_name: 演示技能
description_zh: "${VALID_DESCRIPTION}"
agent_created: true
description: "${VALID_DESCRIPTION}"
---

# 正文
`,
    });
    const result = checkSkill(dir);
    expect(result.ok).toBe(true);
    expect(result.issues.filter((i) => i.severity === "error")).toHaveLength(0);
    expect(result.issues.filter((i) => i.code === "I001")).toHaveLength(0);
    expect(result.stats.files).toBeGreaterThanOrEqual(2);
  });

  it("真正未知的字段只产生 info，不影响 ok", () => {
    const dir = makeValidSkill();
    writeTree(dir, {
      "SKILL.md": `---\nname: demo-skill\ndescription: "${VALID_DESCRIPTION}"\nmy_custom_field: 1\n---\n\n正文\n`,
    });
    const result = checkSkill(dir);
    expect(result.ok).toBe(true);
    expect(codes(dir)).toContain("I001");
  });
});

describe("checkSkill · SKILL.md 与 frontmatter", () => {
  it("缺少 SKILL.md → E001", () => {
    const dir = makeTempDir();
    writeTree(dir, { "a.txt": "hello" });
    expect(codes(dir)).toContain("E001");
    expect(checkSkill(dir).ok).toBe(false);
  });

  it("frontmatter 未闭合 → E002", () => {
    const dir = makeValidSkill();
    writeTree(dir, { "SKILL.md": `---\nname: demo-skill\ndescription: "${VALID_DESCRIPTION}"\n` });
    expect(codes(dir)).toContain("E002");
  });

  it("YAML 语法错误 → E002（字符合规不等于语法合规）", () => {
    const dir = makeValidSkill();
    writeTree(dir, {
      "SKILL.md": `---\nname: [unclosed\ndescription: "${VALID_DESCRIPTION}"\n---\n正文\n`,
    });
    expect(codes(dir)).toContain("E002");
  });

  it("缺 name → E101；name 大写 → E103；name 与目录名不一致 → E104", () => {
    const dir = makeValidSkill();
    writeTree(dir, { "SKILL.md": `---\ndescription: "${VALID_DESCRIPTION}"\n---\n正文\n` });
    expect(codes(dir)).toContain("E101");

    writeTree(dir, { "SKILL.md": skillMd("Demo-Skill") });
    expect(codes(dir)).toContain("E103");

    writeTree(dir, { "SKILL.md": skillMd("other-name") });
    expect(codes(dir)).toContain("E104");
  });

  it("description 缺失 / 过短 / 超长", () => {
    const dir = makeValidSkill();
    writeTree(dir, { "SKILL.md": "---\nname: demo-skill\n---\n正文\n" });
    expect(codes(dir)).toContain("E201");

    writeTree(dir, { "SKILL.md": skillMd("demo-skill", "太短") });
    expect(codes(dir)).toContain("E203");

    writeTree(dir, { "SKILL.md": skillMd("demo-skill", "长".repeat(1100)) });
    expect(codes(dir)).toContain("E203");
  });

  it("正文为空 → W401", () => {
    const dir = makeValidSkill();
    writeTree(dir, { "SKILL.md": skillMd("demo-skill", VALID_DESCRIPTION, "\n") });
    expect(codes(dir)).toContain("W401");
  });
});

describe("checkSkill · 文件与体积", () => {
  it("空目录 → E301", () => {
    const empty = makeTempDir();
    expect(codes(empty)).toContain("E301");
  });

  it("疑似密钥文件即使被排除也报 E303", () => {
    const dir = makeValidSkill();
    writeTree(dir, { ".env": "SECRET=1", "scripts/private.pem": "KEY" });
    const result = checkSkill(dir);
    expect(result.issues.filter((i) => i.code === "E303").length).toBe(2);
    expect(result.ok).toBe(false);
  });

  it("超过 3MB → E302，并列出最占体积的文件", () => {
    const dir = makeValidSkill();
    writeTree(dir, { "assets/big.bin": Buffer.alloc(3 * 1024 * 1024 + 1024, 1) });
    const result = checkSkill(dir);
    const issue = result.issues.find((i) => i.code === "E302");
    expect(issue).toBeDefined();
    expect(issue?.hint).toContain("big.bin");
  });

  it("被排除文件产生 I002 提示", () => {
    const dir = makeValidSkill();
    writeTree(dir, { "_sample/x.txt": "x", "scripts/a.bak": "old" });
    expect(codes(dir)).toContain("I002");
  });
});
