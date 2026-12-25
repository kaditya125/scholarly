import assert from 'node:assert/strict';
import test from 'node:test';
import { buildPdfFromJpegPages, dataUrlToBytes } from '../../src/features/student-passport/export/passportPdfBuilder.ts';

test('buildPdfFromJpegPages emits a valid PDF 1.4 blob with exact page count and xref table', async () => {
  const sampleJpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0xff, 0xd9]);
  const blob = buildPdfFromJpegPages([
    { jpegBytes: sampleJpeg, pixelWidth: 800, pixelHeight: 500 },
    { jpegBytes: sampleJpeg, pixelWidth: 800, pixelHeight: 500 },
  ]);

  assert.equal(blob.type, 'application/pdf');
  const text = await blob.text();
  assert.ok(text.startsWith('%PDF-1.4'), 'PDF header missing');
  assert.ok(text.includes('/Count 2'), 'PDF page count should be 2');
  assert.ok(text.includes('/Filter /DCTDecode'), 'DCTDecode image filter missing');
  assert.ok(text.includes('xref\n0 9'), 'xref table count mismatch for 2 pages (3 + 2*3 = 9 objs)');
  assert.ok(text.trimEnd().endsWith('%%EOF'), 'PDF EOF trailer missing');
});

test('dataUrlToBytes decodes base64 JPEG data URLs accurately', () => {
  const dataUrl = 'data:image/jpeg;base64,/9j/2Q==';
  const bytes = dataUrlToBytes(dataUrl);
  assert.deepEqual([...bytes], [0xff, 0xd8, 0xff, 0xd9]);
});
