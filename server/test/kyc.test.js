import assert from 'node:assert/strict';
import { test } from 'node:test';
import { sniffMime } from '../src/modules/kyc/kyc.files.js';

const pad = (bytes) => Buffer.concat([Buffer.from(bytes), Buffer.alloc(32)]);

test('sniffMime recognises JPG, PNG, WebP and PDF by their real bytes', () => {
  assert.equal(sniffMime(pad([0xff, 0xd8, 0xff, 0xe0])), 'image/jpeg');
  assert.equal(sniffMime(pad([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])), 'image/png');
  assert.equal(sniffMime(Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WEBP'), Buffer.alloc(8)])), 'image/webp');
  assert.equal(sniffMime(Buffer.concat([Buffer.from('%PDF-1.7'), Buffer.alloc(16)])), 'application/pdf');
});

test('sniffMime rejects disguised or unknown files', () => {
  assert.equal(sniffMime(Buffer.from('<html><script>alert(1)</script></html>')), null);
  assert.equal(sniffMime(Buffer.from('MZ' + 'x'.repeat(40))), null); // Windows executable
  assert.equal(sniffMime(Buffer.alloc(4)), null);
  assert.equal(sniffMime(null), null);
});
