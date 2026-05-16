import type { ChangedRange } from "./types.js";

// Git patch 的 hunk 头长这样：@@ -旧起点,旧长度 +新起点,新长度 @@
const HUNK_RE = /^@@ -\d+(?:,\d+)? \+(\d+)(?:,(\d+))? @@/;

// 从 patch 里解析出“新增行”的连续范围，后面用于判断 GitHub 能不能行内评论。
export function parseChangedRanges(patch?: string): ChangedRange[] {
  if (!patch) return [];

  const ranges: ChangedRange[] = [];
  let newLine = 0;
  let active: ChangedRange | undefined;

  for (const line of patch.split("\n")) {
    const hunk = HUNK_RE.exec(line);
    if (hunk) {
      flush();
      newLine = Number(hunk[1]);
      continue;
    }

    if (!newLine) continue;

    if (line.startsWith("+") && !line.startsWith("+++")) {
      // 只记录真正新增的代码行，不记录 +++ 文件头。
      if (!active) {
        active = { start: newLine, end: newLine };
      } else if (active.end + 1 === newLine) {
        active.end = newLine;
      } else {
        ranges.push(active);
        active = { start: newLine, end: newLine };
      }
      newLine += 1;
      continue;
    }

    if (line.startsWith("-") && !line.startsWith("---")) {
      // 删除行不属于新文件行号，不能作为 GitHub RIGHT side 评论位置。
      flush();
      continue;
    }

    flush();
    newLine += 1;
  }

  flush();
  return ranges;

  function flush(): void {
    if (active) {
      ranges.push(active);
      active = undefined;
    }
  }
}

// 提取新增行的行号和文本，给本地启发式规则和 AST fallback 使用。
export function extractAddedLines(patch?: string): Array<{ line: number; text: string }> {
  if (!patch) return [];

  const added: Array<{ line: number; text: string }> = [];
  let newLine = 0;

  for (const line of patch.split("\n")) {
    const hunk = HUNK_RE.exec(line);
    if (hunk) {
      newLine = Number(hunk[1]);
      continue;
    }

    if (!newLine) continue;

    if (line.startsWith("+") && !line.startsWith("+++")) {
      added.push({ line: newLine, text: line.slice(1) });
      newLine += 1;
      continue;
    }

    if (line.startsWith("-") && !line.startsWith("---")) {
      continue;
    }

    newLine += 1;
  }

  return added;
}

// 粗略衡量 PR 大小，模型路由会用它判断是否需要长上下文模型。
export function diffSizeScore(files: Array<{ additions: number; deletions: number }>): number {
  return files.reduce((sum, file) => sum + file.additions + file.deletions, 0);
}
