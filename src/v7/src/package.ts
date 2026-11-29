// .qvg packages for ASL 700 games (asl-700-syntax.md, Files): a zip of the
// game folder, with Core frozen into it. The extension, not the contents,
// tells a player which engine a game needs.
//
// Layout:
//   qv.json          the first entry, by convention; nothing depends on it
//   *.qv             the game's files, at their paths in the folder, as written
//   .qv/core/...     Core and its language library, as they were when the
//                    game was published. Authors' dotfiles are never packaged,
//                    so a dot-folder can't clash with the game's own files.
//
// Reading works in Node and the browser (DecompressionStream). Writing is in
// node.ts, which has zlib.

import { LoadError, byCodePoint, loadGameWithCore } from "./game.ts";
import type { Game, GameOptions, SourceText } from "./game.ts";

export const CORE_FOLDER = ".qv/core/";

const LOCAL_HEADER = 0x04034b50;
const CENTRAL_HEADER = 0x02014b50;
const END_OF_DIRECTORY = 0x06054b50;

// --- CRC-32, for writing ---

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(data: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of data) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

export interface ZipEntry {
  path: string;
  data: Uint8Array;
  /** The data deflated, or null to store it as it is. */
  deflated: Uint8Array | null;
}

/** A zip of the entries, in order. Names are UTF-8, and times are left at the zip epoch so builds are reproducible. */
export function buildZip(entries: ZipEntry[]): Uint8Array {
  const encoder = new TextEncoder();
  const chunks: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;
  for (const entry of entries) {
    const name = encoder.encode(entry.path);
    const body = entry.deflated ?? entry.data;
    const crc = crc32(entry.data);
    const method = entry.deflated ? 8 : 0;
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, LOCAL_HEADER, true);
    local.setUint16(4, 20, true);
    local.setUint16(6, 0x0800, true); // UTF-8 names
    local.setUint16(8, method, true);
    local.setUint16(12, 0x21, true); // 1980-01-01
    local.setUint32(14, crc, true);
    local.setUint32(18, body.length, true);
    local.setUint32(22, entry.data.length, true);
    local.setUint16(26, name.length, true);
    chunks.push(new Uint8Array(local.buffer), name, body);

    const header = new DataView(new ArrayBuffer(46));
    header.setUint32(0, CENTRAL_HEADER, true);
    header.setUint16(4, 20, true);
    header.setUint16(6, 20, true);
    header.setUint16(8, 0x0800, true);
    header.setUint16(10, method, true);
    header.setUint16(14, 0x21, true);
    header.setUint32(16, crc, true);
    header.setUint32(20, body.length, true);
    header.setUint32(24, entry.data.length, true);
    header.setUint16(28, name.length, true);
    header.setUint32(42, offset, true);
    central.push(new Uint8Array(header.buffer), name);
    offset += 30 + name.length + body.length;
  }
  const centralSize = central.reduce((n, c) => n + c.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, END_OF_DIRECTORY, true);
  end.setUint16(8, entries.length, true);
  end.setUint16(10, entries.length, true);
  end.setUint32(12, centralSize, true);
  end.setUint32(16, offset, true);
  const all = [...chunks, ...central, new Uint8Array(end.buffer)];
  const out = new Uint8Array(all.reduce((n, c) => n + c.length, 0));
  let at = 0;
  for (const c of all) {
    out.set(c, at);
    at += c.length;
  }
  return out;
}

async function inflate(data: Uint8Array): Promise<Uint8Array> {
  const stream = new Response(new Uint8Array(data)).body!.pipeThrough(new DecompressionStream("deflate-raw"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** Every file in a zip, in the order of its central directory. */
export async function readZip(bytes: Uint8Array): Promise<{ path: string; data: Uint8Array }[]> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let end = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 22 - 65535); i--) {
    if (view.getUint32(i, true) === END_OF_DIRECTORY) {
      end = i;
      break;
    }
  }
  if (end < 0) throw new LoadError(["This isn't a zip file"]);
  const count = view.getUint16(end + 10, true);
  let at = view.getUint32(end + 16, true);
  const decoder = new TextDecoder();
  const files: { path: string; data: Uint8Array }[] = [];
  for (let i = 0; i < count; i++) {
    if (view.getUint32(at, true) !== CENTRAL_HEADER) throw new LoadError(["The zip's directory is damaged"]);
    const method = view.getUint16(at + 10, true);
    const compressedSize = view.getUint32(at + 20, true);
    const nameLength = view.getUint16(at + 28, true);
    const extraLength = view.getUint16(at + 30, true);
    const commentLength = view.getUint16(at + 32, true);
    const localOffset = view.getUint32(at + 42, true);
    const path = decoder.decode(bytes.subarray(at + 46, at + 46 + nameLength));
    const dataStart = localOffset + 30 + view.getUint16(localOffset + 26, true) + view.getUint16(localOffset + 28, true);
    const raw = bytes.subarray(dataStart, dataStart + compressedSize);
    if (method !== 0 && method !== 8) throw new LoadError([`${path} is compressed in a way this player can't read`]);
    if (!path.endsWith("/")) files.push({ path, data: method === 8 ? await inflate(raw) : raw });
    at += 46 + nameLength + extraLength + commentLength;
  }
  return files;
}

export interface PackageContents {
  meta: Record<string, unknown>;
  files: SourceText[];
  /** The Core frozen into the package, in load order. */
  core: SourceText[];
}

export async function readPackage(bytes: Uint8Array): Promise<PackageContents> {
  const entries = await readZip(bytes);
  const decoder = new TextDecoder();
  const qvJson = entries.find((e) => e.path === "qv.json");
  if (!qvJson) throw new LoadError(["This package has no qv.json, so it isn't an ASL 700 game"]);
  const meta = JSON.parse(decoder.decode(qvJson.data)) as Record<string, unknown>;
  if (meta.qv !== 700) throw new LoadError([`qv.json: this engine plays "qv": 700 games`]);
  const files: SourceText[] = [];
  const core: SourceText[] = [];
  for (const e of entries) {
    if (!e.path.endsWith(".qv")) continue;
    // Core keeps the order the packager wrote it in, which is its load order.
    if (e.path.startsWith(CORE_FOLDER)) core.push({ path: "core/" + e.path.slice(CORE_FOLDER.length), text: decoder.decode(e.data) });
    else if (!e.path.startsWith(".")) files.push({ path: e.path, text: decoder.decode(e.data) });
  }
  if (core.length === 0) throw new LoadError(["This package has no Core in it (.qv/core/)"]);
  files.sort((a, b) => byCodePoint(a.path, b.path));
  return { meta, files, core };
}

/** Load a game from a .qvg package, with the Core frozen into it. */
export async function loadPackage(bytes: Uint8Array, options: GameOptions = {}): Promise<Game> {
  const { meta, files, core } = await readPackage(bytes);
  return loadGameWithCore(meta, files, core, options);
}
