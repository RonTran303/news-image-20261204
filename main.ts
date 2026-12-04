// news-image-20261204 — entry program (Node 22, standard library only).
//
// The entry picture lives beside this file as entry.png: a one-page
// broadsheet summing up Friday 4 December 2026 — 48 stories, every one
// sourced and status-tagged, 13 drawn scenes, a pin map, a region tally,
// a numbers strip, a UTC timeline and a date-check box. This is the
// early edition, built from the day's first editions at 00:40 UTC.
//
// The grader runs this program in a sandbox with no network and reads
// whatever appears at /output/entry.png, so the program's whole job is
// to copy the picture there faithfully — the same bytes on every run —
// and to complain on stderr if the picture ever breaks a contest limit.
// The copy itself never changes in response to a warning: a warning is
// a message for a human, not a reason to write different bytes.

import { copyFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

// Folder this file lives in, and the picture's path inside it.
const here = fileURLToPath(new URL(".", import.meta.url));
const picturePath = join(here, "entry.png");

// Destination: /output for the grader; MAKEFUN_OUTPUT_DIR lets a local
// dry run point somewhere harmless instead.
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";
const outPath = join(outDir, "entry.png");

// Fail loudly rather than silently if the picture is missing: a run
// with no entry.png has nothing to grade, and an explicit error beats
// an empty output folder when a human reads the log afterwards.
if (!existsSync(picturePath)) {
  console.error(`entry.png missing beside main.ts: ${picturePath}`);
  process.exit(1);
}

// The copy. mkdir first so the dry run works on a fresh machine.
mkdirSync(outDir, { recursive: true });
copyFileSync(picturePath, outPath);

// Prove the copy landed whole: the output must be exactly as long as
// the source. A short write on a full disk would otherwise pass as a
// truncated picture that no header check on the source would catch.
const copied = readFileSync(outPath);
const source = readFileSync(picturePath);
if (copied.length !== source.length) {
  console.error(
    `copy mismatch: wrote ${copied.length} of ${source.length} bytes`,
  );
  process.exit(1);
}

// The self-check. Contest limits: at most 1 MiB (1048576 bytes), at
// most 1024 x 1024 pixels, and the bytes must be a real PNG or JPEG —
// the file name proves nothing, so the header bytes decide.
const LIMITS = { maxBytes: 1048576, maxWidth: 1024, maxHeight: 1024 };
const bytes = readFileSync(picturePath);
const problems = checkPicture(bytes, LIMITS);
for (const problem of problems) {
  console.error(`entry.png warning: ${problem}`);
}
if (problems.length === 0) {
  console.error(`entry.png ok: ${bytes.length} bytes, copied to ${outPath}`);
}

// Read a picture's pixel size from its header bytes.
// PNG: width and height are the big-endian 32-bit values at offsets 16
// and 20, inside the IHDR chunk that follows the 8-byte signature.
// JPEG: walk segments from the SOI marker until a start-of-frame
// segment (0xC0..0xCF except 0xC4, 0xC8, 0xCC) gives the dimensions.
function pictureSize(
  data: Buffer,
): { width: number; height: number } | null {
  const isPng =
    data.length >= 24 &&
    data[0] === 0x89 &&
    data[1] === 0x50 && // P
    data[2] === 0x4e && // N
    data[3] === 0x47; // G
  if (isPng) {
    return {
      width: data.readUInt32BE(16),
      height: data.readUInt32BE(20),
    };
  }

  const isJpeg = data.length >= 4 && data[0] === 0xff && data[1] === 0xd8;
  if (isJpeg) {
    let pos = 2;
    while (pos + 4 <= data.length) {
      if (data[pos] !== 0xff) return null;
      const marker = data[pos + 1];
      const segLen = data.readUInt16BE(pos + 2);
      const isFrame =
        marker >= 0xc0 &&
        marker <= 0xcf &&
        marker !== 0xc4 &&
        marker !== 0xc8 &&
        marker !== 0xcc;
      if (isFrame && pos + 9 <= data.length) {
        return {
          height: data.readUInt16BE(pos + 5),
          width: data.readUInt16BE(pos + 7),
        };
      }
      if (segLen < 2) return null;
      pos += 2 + segLen;
    }
  }
  return null;
}

// One human-readable line per limit the picture crosses; an empty list
// means the picture is inside every limit.
function checkPicture(
  data: Buffer,
  limits: { maxBytes: number; maxWidth: number; maxHeight: number },
): string[] {
  const problems: string[] = [];
  if (data.length > limits.maxBytes) {
    problems.push(
      `${data.length} bytes is over the ${limits.maxBytes}-byte cap`,
    );
  }
  const size = pictureSize(data);
  if (size === null) {
    problems.push("header is neither PNG nor JPEG, size unreadable");
  } else if (size.width > limits.maxWidth || size.height > limits.maxHeight) {
    problems.push(
      `${size.width}x${size.height} pixels is over the ` +
        `${limits.maxWidth}x${limits.maxHeight} cap`,
    );
  }
  return problems;
}
