import { inflateRawSync } from 'zlib';

const MAX_ENTRIES = 400;
const MAX_ENTRY_BYTES = 8 * 1024 * 1024;

/** Minimal, dependency-free ZIP reader (stored + deflate) for OOXML (.pptx/.docx/.xlsx) preview extraction. */
function unzipEntries(buffer: Buffer, filter: (name: string) => boolean): Map<string, Buffer> {
  const out = new Map<string, Buffer>();
  // Locate End of Central Directory (EOCD) signature 0x06054b50 from the tail.
  let eocd = -1;
  const minOffset = Math.max(0, buffer.length - 65557);
  for (let i = buffer.length - 22; i >= minOffset; i--) {
    if (buffer.readUInt32LE(i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) return out;

  const totalEntries = Math.min(buffer.readUInt16LE(eocd + 10), MAX_ENTRIES);
  let offset = buffer.readUInt32LE(eocd + 16);

  for (let i = 0; i < totalEntries && offset + 46 <= buffer.length; i++) {
    if (buffer.readUInt32LE(offset) !== 0x02014b50) break;
    const method = buffer.readUInt16LE(offset + 10);
    const compressedSize = buffer.readUInt32LE(offset + 20);
    const uncompressedSize = buffer.readUInt32LE(offset + 24);
    const nameLen = buffer.readUInt16LE(offset + 28);
    const extraLen = buffer.readUInt16LE(offset + 30);
    const commentLen = buffer.readUInt16LE(offset + 32);
    const localHeaderOffset = buffer.readUInt32LE(offset + 42);
    const name = buffer.subarray(offset + 46, offset + 46 + nameLen).toString('utf8');
    offset += 46 + nameLen + extraLen + commentLen;

    if (!filter(name) || uncompressedSize > MAX_ENTRY_BYTES || localHeaderOffset + 30 > buffer.length) continue;
    if (buffer.readUInt32LE(localHeaderOffset) !== 0x04034b50) continue;
    const localNameLen = buffer.readUInt16LE(localHeaderOffset + 26);
    const localExtraLen = buffer.readUInt16LE(localHeaderOffset + 28);
    const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen;
    if (dataStart + compressedSize > buffer.length) continue;

    const raw = buffer.subarray(dataStart, dataStart + compressedSize);
    try {
      const content = method === 0 ? Buffer.from(raw) : method === 8 ? inflateRawSync(raw) : null;
      if (content && content.length <= MAX_ENTRY_BYTES) out.set(name, content);
    } catch {
      /* skip corrupt entry */
    }
  }
  return out;
}

function decodeXmlEntities(text: string): string {
  return text
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(parseInt(dec, 10)));
}

function extractTagLines(xml: string, paragraphTag: string, textTag: string): string[] {
  const pRegex = new RegExp(`<${paragraphTag}\\b[^>]*>([\\s\\S]*?)<\\/${paragraphTag}>`, 'g');
  const tRegex = new RegExp(`<${textTag}\\b[^>]*>([\\s\\S]*?)<\\/${textTag}>`, 'g');
  const lines: string[] = [];
  let pMatch: RegExpExecArray | null;
  while ((pMatch = pRegex.exec(xml)) !== null) {
    const chunk = pMatch[1];
    let line = '';
    let tMatch: RegExpExecArray | null;
    while ((tMatch = tRegex.exec(chunk)) !== null) {
      line += decodeXmlEntities(tMatch[1]);
    }
    const trimmed = line.trim();
    if (trimmed) lines.push(trimmed);
  }
  return lines;
}

export function extractPptxSlides(buffer: Buffer): Array<{ number: number; lines: string[] }> {
  const entries = unzipEntries(buffer, (name) => /^ppt\/slides\/slide\d+\.xml$/i.test(name));
  const slideNames = [...entries.keys()].sort((a, b) => {
    const na = Number(a.match(/slide(\d+)\.xml/i)?.[1] ?? 0);
    const nb = Number(b.match(/slide(\d+)\.xml/i)?.[1] ?? 0);
    return na - nb;
  });
  return slideNames.slice(0, 100).map((name, idx) => {
    const xml = entries.get(name)!.toString('utf8');
    return { number: idx + 1, lines: extractTagLines(xml, 'a:p', 'a:t') };
  });
}

export function extractDocxParagraphs(buffer: Buffer): string[] {
  const entries = unzipEntries(buffer, (name) => name === 'word/document.xml');
  const doc = entries.get('word/document.xml');
  if (!doc) return [];
  return extractTagLines(doc.toString('utf8'), 'w:p', 'w:t').slice(0, 1000);
}

export function extractXlsxRows(buffer: Buffer): string[][] {
  const entries = unzipEntries(
    buffer,
    (name) => name === 'xl/sharedStrings.xml' || /^xl\/worksheets\/sheet1\.xml$/i.test(name),
  );
  const shared: string[] = [];
  const ssXml = entries.get('xl/sharedStrings.xml')?.toString('utf8');
  if (ssXml) {
    const siRegex = /<si\b[^>]*>([\s\S]*?)<\/si>/g;
    let siMatch: RegExpExecArray | null;
    while ((siMatch = siRegex.exec(ssXml)) !== null) {
      const tRegex = /<t\b[^>]*>([\s\S]*?)<\/t>/g;
      let val = '';
      let tMatch: RegExpExecArray | null;
      while ((tMatch = tRegex.exec(siMatch[1])) !== null) val += decodeXmlEntities(tMatch[1]);
      shared.push(val);
    }
  }
  const sheetBuf = entries.get('xl/worksheets/sheet1.xml');
  if (!sheetBuf) return [];
  const xml = sheetBuf.toString('utf8');
  const rows: string[][] = [];
  const rowRegex = /<row\b[^>]*>([\s\S]*?)<\/row>/g;
  let rMatch: RegExpExecArray | null;
  while ((rMatch = rowRegex.exec(xml)) !== null && rows.length < 200) {
    const cells: string[] = [];
    const cellRegex = /<c\b([^>]*)>([\s\S]*?)<\/c>/g;
    let cMatch: RegExpExecArray | null;
    while ((cMatch = cellRegex.exec(rMatch[1])) !== null && cells.length < 30) {
      const attrs = cMatch[1];
      const inner = cMatch[2];
      const isShared = /\bt="s"/.test(attrs);
      const isInline = /\bt="inlineStr"/.test(attrs);
      if (isInline) {
        const t = inner.match(/<t\b[^>]*>([\s\S]*?)<\/t>/);
        cells.push(t ? decodeXmlEntities(t[1]) : '');
      } else {
        const v = inner.match(/<v>([\s\S]*?)<\/v>/);
        if (!v) cells.push('');
        else if (isShared) cells.push(shared[Number(v[1])] ?? '');
        else cells.push(decodeXmlEntities(v[1]));
      }
    }
    if (cells.some((c) => c.trim() !== '')) rows.push(cells);
  }
  return rows;
}
