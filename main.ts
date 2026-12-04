// Entry program for the make.fun news-image-20261204 bounty.
//
// What this repo holds is a single picture, entry.png: a one-page
// broadsheet summing up Friday 4 December 2026 in 48 stories, each one
// sourced and given a certainty label. This is the early edition,
// drawn from the first editions of the day at 00:40 UTC.
//
// The grader runs this file with Node 22, no network, and grades
// whatever lands at /output/entry.png. So the program does one small
// job: read the picture, write it out unchanged, and prove the copy
// is whole. If the picture ever broke a contest limit, the program
// says so on stderr — but it still writes the same bytes, because a
// warning is a note for a human, not a reason to change the entry.

import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const MAX_BYTES = 1_048_576;
const MAX_SIDE = 1024;

function main(): void {
  const folder = dirname(fileURLToPath(import.meta.url));
  const picture = join(folder, "entry.png");
  if (!existsSync(picture)) {
    console.error(`no picture beside this program: ${picture}`);
    process.exit(1);
  }

  const bytes = readFileSync(picture);
  const targetDir = process.env["MAKEFUN_OUTPUT_DIR"] ?? "/output";
  const target = join(targetDir, "entry.png");
  mkdirSync(targetDir, { recursive: true });
  writeFileSync(target, bytes);

  // The copy must be the picture, byte for byte: hash both sides and
  // compare, so a short write on a full disk cannot pass silently.
  const digest = (b: Buffer): string => createHash("sha256").update(b).digest("hex");
  const written = readFileSync(target);
  if (digest(written) !== digest(bytes)) {
    console.error(
      `copy is not whole: wrote ${written.length} of ${bytes.length} bytes`,
    );
    process.exit(1);
  }

  const faults = checkLimits(bytes);
  if (faults.length > 0) {
    for (const fault of faults) console.error(`entry.png warning: ${fault}`);
  } else {
    const size = readSize(bytes);
    console.error(
      `entry.png ok: ${bytes.length} bytes` +
        (size ? `, ${size.width}x${size.height} pixels` : "") +
        `, sha256 ${digest(bytes).slice(0, 12)}…` +
        `, copied to ${target}`,
    );
  }
}

// Every limit the picture breaks, as one line each. An empty list
// means the picture is inside the contest limits: at most 1 MiB and
// at most 1024 by 1024 pixels, and a real PNG or JPEG — the file name
// proves nothing, so the header bytes decide.
function checkLimits(data: Buffer): string[] {
  const faults: string[] = [];
  if (data.length > MAX_BYTES) {
    faults.push(`${data.length} bytes is over the ${MAX_BYTES}-byte cap`);
  }
  const size = readSize(data);
  if (size === null) {
    faults.push("header is neither PNG nor JPEG, size unreadable");
  } else if (size.width > MAX_SIDE || size.height > MAX_SIDE) {
    faults.push(
      `${size.width}x${size.height} pixels is over the ${MAX_SIDE}x${MAX_SIDE} cap`,
    );
  }
  return faults;
}

// A picture's pixel size from its first bytes, or null when the bytes
// are neither a PNG nor a JPEG.
//
// PNG: the width and height are the big-endian 32-bit values at
// offsets 16 and 20, inside the IHDR chunk after the 8-byte signature.
// JPEG: walk the segments from the SOI marker until a start-of-frame
// segment (0xC0..0xCF, skipping 0xC4, 0xC8 and 0xCC) gives them.
function readSize(
  data: Buffer,
): { width: number; height: number } | null {
  const pngMagic = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (
    data.length >= 24 &&
    pngMagic.every((byte, i) => data[i] === byte) &&
    data.toString("ascii", 12, 16) === "IHDR"
  ) {
    return { width: data.readUInt32BE(16), height: data.readUInt32BE(20) };
  }
  if (data.length < 4 || data[0] !== 0xff || data[1] !== 0xd8) return null;
  let at = 2;
  while (at + 9 <= data.length) {
    if (data[at] !== 0xff) return null;
    const marker = data[at + 1];
    if (marker === 0xff) {
      at += 1;
      continue;
    }
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd8)) {
      at += 2;
      continue;
    }
    const isFrame =
      marker >= 0xc0 &&
      marker <= 0xcf &&
      marker !== 0xc4 &&
      marker !== 0xc8 &&
      marker !== 0xcc;
    if (isFrame) {
      return { height: data.readUInt16BE(at + 5), width: data.readUInt16BE(at + 7) };
    }
    if (marker === 0xd9 || marker === 0xda) return null;
    at += 2 + data.readUInt16BE(at + 2);
  }
  return null;
}

main();
