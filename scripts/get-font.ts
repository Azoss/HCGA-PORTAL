/**
 * Downloads Satoshi from Fontshare before a build, because its licence allows
 * self-hosting but not sharing the file in a public repository.
 */
import { inflateRawSync } from "node:zlib";
import { file, write } from "bun";

const TARGET = "public/fonts/Satoshi-Variable.woff2";
const SOURCE = "https://api.fontshare.com/v2/fonts/download/satoshi";
const ENTRY = "/WEB/fonts/Satoshi-Variable.woff2";
const CENTRAL_HEADER = 0x02_01_4b_50;
const STORED = 0;

/** Finds one file through the central directory at the end of the archive. */
function readEntry(zip: Buffer, suffix: string) {
  const end = zip.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  let at = zip.readUInt32LE(end + 16);
  while (zip.readUInt32LE(at) === CENTRAL_HEADER) {
    const nameLength = zip.readUInt16LE(at + 28);
    const name = zip.toString("utf8", at + 46, at + 46 + nameLength);
    if (name.endsWith(suffix)) {
      const local = zip.readUInt32LE(at + 42);
      const start =
        local +
        30 +
        zip.readUInt16LE(local + 26) +
        zip.readUInt16LE(local + 28);
      const data = zip.subarray(start, start + zip.readUInt32LE(at + 20));
      return zip.readUInt16LE(at + 10) === STORED ? data : inflateRawSync(data);
    }
    at +=
      46 + nameLength + zip.readUInt16LE(at + 30) + zip.readUInt16LE(at + 32);
  }
  throw new Error(`${suffix} is not in the download`);
}

if (!(await file(TARGET).exists())) {
  try {
    const response = await fetch(SOURCE);
    if (!response.ok) {
      throw new Error(`Fontshare answered ${response.status}`);
    }
    const font = readEntry(Buffer.from(await response.arrayBuffer()), ENTRY);
    if (font.toString("latin1", 0, 4) !== "wOF2") {
      throw new Error("The download is not a WOFF2 font");
    }
    await write(TARGET, font);
    console.log("Downloaded Satoshi.");
  } catch (error) {
    console.warn("Satoshi is missing, so the system font is used.", error);
  }
}
