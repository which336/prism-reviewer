import type { ChangedRange } from "./types.js";

const HUNK_RE = /^@@ -\d+(?:,\d+)? \+(\d+)(?:,(\d+))? @@/;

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

export function diffSizeScore(files: Array<{ additions: number; deletions: number }>): number {
  return files.reduce((sum, file) => sum + file.additions + file.deletions, 0);
}
