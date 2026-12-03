import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { zipSync } from "fflate";
import { LIMIT_BYTES, collectFiles, normalizeZipPath } from "./collect.js";
import type { PackResult } from "./types.js";

export class PackError extends Error {}

/** 固定时间戳，保证同一机器上重复打包字节一致（可重现构建）。 */
const FIXED_MTIME = "1980-01-01T00:00:00.000Z";

export interface PackOptions {
  /** 输出 zip 路径。 */
  out: string;
  /** 解压后大小上限，默认 3MB（测试可调低）。 */
  limitBytes?: number;
}

export function packSkill(dir: string, options: PackOptions): PackResult {
  const abs = path.resolve(dir);
  const limit = options.limitBytes ?? LIMIT_BYTES;
  const { files } = collectFiles(abs);

  if (files.length === 0) {
    throw new PackError("未找到可打包文件，请检查技能目录与排除规则。");
  }
  const totalBytes = files.reduce((n, f) => n + f.size, 0);
  if (totalBytes > limit) {
    const biggest = [...files].sort((a, b) => b.size - a.size).slice(0, 5);
    const detail = biggest
      .map((f) => `  ${String(f.size).padStart(10)}  ${f.rel.replace(/\\/g, "/")}`)
      .join("\n");
    throw new PackError(
      `超出大小限制：${totalBytes} 字节 > ${limit} 字节。\n最占体积的 5 个文件：\n${detail}`,
    );
  }

  const entries: Record<string, Uint8Array> = {};
  const manifest: Record<string, string> = {};
  for (const file of files) {
    // 扁平结构：zip 根目录直接是 SKILL.md，不套外层技能目录。
    // normalizeZipPath 统一分隔符并做 zip-slip 防护。
    const zipPath = normalizeZipPath(file.rel);
    const content = readFileSync(file.abs);
    entries[zipPath] = new Uint8Array(content);
    manifest[zipPath] = createHash("sha256").update(content).digest("hex");
  }

  const zipped = zipSync(entries, { level: 6, mtime: FIXED_MTIME });
  const out = path.resolve(options.out);
  mkdirSync(path.dirname(out), { recursive: true });
  writeFileSync(out, zipped);

  return {
    out,
    files: files.length,
    rawBytes: totalBytes,
    zipBytes: zipped.length,
    topLevel: [...new Set(Object.keys(entries).map((k) => k.split("/")[0] ?? k))].sort(),
    manifest,
  };
}
