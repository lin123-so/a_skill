import { writeFileSync } from "node:fs";
import path from "node:path";
import { checkSkill } from "./check.js";
import { PackError, packSkill } from "./pack.js";
import { formatBytes, formatCheckResult, gray, green, red } from "./report.js";

export interface CliIO {
  out: (text: string) => void;
  err: (text: string) => void;
}

interface Flags {
  json: boolean;
  strict: boolean;
  force: boolean;
  out?: string;
  manifest?: string;
  positionals: string[];
}

function parseFlags(argv: string[]): Flags {
  const flags: Flags = { json: false, strict: false, force: false, positionals: [] };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    switch (arg) {
      case "--json":
        flags.json = true;
        break;
      case "--strict":
        flags.strict = true;
        break;
      case "--force":
        flags.force = true;
        break;
      case "-o":
      case "--out": {
        const value = argv[++i];
        if (value !== undefined) flags.out = value;
        break;
      }
      case "--manifest":
        flags.manifest = argv[++i] ?? "";
        break;
      default:
        if (arg !== undefined) flags.positionals.push(arg);
    }
  }
  return flags;
}

const HELP = `a-skill — Agent 技能的规范校验与打包工具

用法:
  a-skill check <dir> [--json] [--strict]     校验技能目录（--strict 时 warning 也失败）
  a-skill pack  <dir> [-o out.zip] [--force] [--json] [--manifest [path]]
                                              打包为符合上架规范的扁平 zip
  a-skill --version                           显示版本

pack 默认先执行 check，存在 error 时中止；--force 可跳过校验。
退出码: 0 成功 / 1 校验或打包失败 / 2 用法错误
`;

export function run(argv: string[], io: CliIO): number {
  const [command, ...rest] = argv;
  if (command === "--version" || command === "-v") {
    io.out("0.1.0");
    return 0;
  }
  if (command === undefined || command === "--help" || command === "-h" || command === "help") {
    io.out(HELP);
    return command === undefined ? 2 : 0;
  }

  const flags = parseFlags(rest);
  const dir = flags.positionals[0];
  if (dir === undefined) {
    io.err(red("缺少技能目录参数。"));
    io.err(HELP);
    return 2;
  }

  if (command === "check") {
    const result = checkSkill(dir);
    io.out(flags.json ? JSON.stringify(result, null, 2) : formatCheckResult(result));
    const hasWarning = result.issues.some((i) => i.severity === "warning");
    return result.ok && !(flags.strict && hasWarning) ? 0 : 1;
  }

  if (command === "pack") {
    if (!flags.force) {
      const result = checkSkill(dir);
      if (!result.ok) {
        io.out(flags.json ? JSON.stringify(result, null, 2) : formatCheckResult(result));
        io.err(red("\n校验未通过，打包中止。确认无误可用 --force 跳过。"));
        return 1;
      }
    }
    const out = flags.out ?? path.join("dist", `${path.basename(path.resolve(dir))}.zip`);
    try {
      const result = packSkill(dir, { out });
      if (flags.manifest !== undefined) {
        const manifestPath = flags.manifest === "" ? `${result.out}.manifest.json` : flags.manifest;
        writeFileSync(manifestPath, `${JSON.stringify(result.manifest, null, 2)}\n`, "utf8");
        if (!flags.json) io.out(gray(`manifest 已写入: ${manifestPath}`));
      }
      if (flags.json) {
        io.out(JSON.stringify(result, null, 2));
      } else {
        io.out(green(`✓ 已打包 ${result.files} 个文件 → ${result.out}`));
        io.out(
          `  解压后 ${formatBytes(result.rawBytes)} / zip ${formatBytes(result.zipBytes)} · 顶层条目: ${result.topLevel.join(", ")}`,
        );
      }
      return 0;
    } catch (e) {
      if (e instanceof PackError) {
        io.err(red(`打包失败: ${e.message}`));
        return 1;
      }
      throw e;
    }
  }

  io.err(red(`未知命令: ${command}`));
  io.err(HELP);
  return 2;
}
