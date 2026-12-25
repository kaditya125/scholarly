/**
 * Minimal zero-dependency PDF 1.4 builder embedding high-resolution JPEG page images.
 * Every page is sized cleanly in points (default landscape spread 864 x 576 pt = 12 x 8 in).
 * Guarantees valid xref byte offsets, crisp DCTDecode image streams, and zero blank pages.
 */

export interface PdfJpegPage {
  jpegBytes: Uint8Array;
  pixelWidth: number;
  pixelHeight: number;
}

function asciiBytes(str: string): Uint8Array {
  const out = new Uint8Array(str.length);
  for (let i = 0; i < str.length; i += 1) {
    out[i] = str.charCodeAt(i) & 0xff;
  }
  return out;
}

function concatUint8(parts: Uint8Array[]): Uint8Array {
  let total = 0;
  for (const p of parts) total += p.length;
  const out = new Uint8Array(total);
  let offset = 0;
  for (const p of parts) {
    out.set(p, offset);
    offset += p.length;
  }
  return out;
}

export function dataUrlToBytes(dataUrl: string): Uint8Array {
  const commaIdx = dataUrl.indexOf(',');
  const b64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
}

export function buildPdfFromJpegPages(pages: PdfJpegPage[], pageWidthPt = 864, pageHeightPt = 576): Blob {
  if (pages.length === 0) {
    throw new Error('Cannot build PDF with zero pages.');
  }

  // Object numbering:
  //   1: Catalog
  //   2: Pages
  //   For each page i (0-based):
  //     pageObj = 3 + i * 3
  //     contentObj = 4 + i * 3
  //     imgObj = 5 + i * 3
  const chunks: Uint8Array[] = [];
  const offsets: number[] = [0]; // object 0 unused
  let cursor = 0;

  const push = (bytes: Uint8Array) => {
    chunks.push(bytes);
    cursor += bytes.length;
  };
  const pushStr = (s: string) => push(asciiBytes(s));

  pushStr('%PDF-1.4\n%\xFF\xFF\xFF\xFF\n');

  const writeObj = (objNum: number, body: Uint8Array[]) => {
    offsets[objNum] = cursor;
    pushStr(`${objNum} 0 obj\n`);
    for (const part of body) push(part);
    pushStr('\nendobj\n');
  };

  const pageKids: string[] = [];
  for (let i = 0; i < pages.length; i += 1) {
    pageKids.push(`${3 + i * 3} 0 R`);
  }

  writeObj(1, [asciiBytes('<< /Type /Catalog /Pages 2 0 R >>')]);
  writeObj(2, [asciiBytes(`<< /Type /Pages /Kids [ ${pageKids.join(' ')} ] /Count ${pages.length} >>`)]);

  for (let i = 0; i < pages.length; i += 1) {
    const p = pages[i];
    const pageNum = 3 + i * 3;
    const contentNum = 4 + i * 3;
    const imgNum = 5 + i * 3;
    const imgName = `/Im${i}`;

    // Contain-fit inside page box preserving exact aspect ratio
    const imgAspect = p.pixelWidth / Math.max(1, p.pixelHeight);
    const boxAspect = pageWidthPt / pageHeightPt;
    let drawW = pageWidthPt;
    let drawH = pageHeightPt;
    if (imgAspect > boxAspect) {
      drawH = pageWidthPt / imgAspect;
    } else {
      drawW = pageHeightPt * imgAspect;
    }
    const drawX = (pageWidthPt - drawW) / 2;
    const drawY = (pageHeightPt - drawH) / 2;

    // Subtle botanical green mat fill behind centered spreads
    const contentStream = [
      'q',
      '0.219 0.408 0.298 rg',
      `0 0 ${pageWidthPt.toFixed(2)} ${pageHeightPt.toFixed(2)} re f`,
      `${drawW.toFixed(2)} 0 0 ${drawH.toFixed(2)} ${drawX.toFixed(2)} ${drawY.toFixed(2)} cm`,
      `${imgName} Do`,
      'Q',
    ].join('\n');
    const contentBytes = asciiBytes(contentStream);

    writeObj(pageNum, [
      asciiBytes(
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidthPt} ${pageHeightPt}] ` +
          `/Resources << /XObject << ${imgName} ${imgNum} 0 R >> >> /Contents ${contentNum} 0 R >>`,
      ),
    ]);

    writeObj(contentNum, [
      asciiBytes(`<< /Length ${contentBytes.length} >>\nstream\n`),
      contentBytes,
      asciiBytes('\nendstream'),
    ]);

    writeObj(imgNum, [
      asciiBytes(
        `<< /Type /XObject /Subtype /Image /Width ${p.pixelWidth} /Height ${p.pixelHeight} ` +
          `/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.jpegBytes.length} >>\nstream\n`,
      ),
      p.jpegBytes,
      asciiBytes('\nendstream'),
    ]);
  }

  const totalObjs = 3 + pages.length * 3;
  const xrefStart = cursor;
  pushStr(`xref\n0 ${totalObjs}\n`);
  pushStr('0000000000 65535 f \n');
  for (let i = 1; i < totalObjs; i += 1) {
    const off = String(offsets[i] ?? 0).padStart(10, '0');
    pushStr(`${off} 00000 n \n`);
  }
  pushStr(`trailer\n<< /Size ${totalObjs} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`);

  const merged = concatUint8(chunks);
  return new Blob([merged.buffer.slice(merged.byteOffset, merged.byteOffset + merged.byteLength) as ArrayBuffer], {
    type: 'application/pdf',
  });
}
