import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { mkdtempDisposableSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { writeRelease } from './view/release.mjs';
import { compareRelease, verifyRelease } from './view/compare.mjs';

const valid = '&[("a","text/plain",2,4),\n("b","text/plain",0,2)]';
function fixture(t, many = true) {
  const dir = mkdtempDisposableSync(join(tmpdir(), 'clipo-release-'));
  t.after(() => dir.remove());
  const name = many ? 'Draw.io' : 'Excalidraw';
  const id = many ? 'clipo.drawio' : 'clipo.canvas';
  const manifest = {
    id,
    name,
    version: many ? '1.1.0' : '1.4.0',
    apiVersion: 1,
    permissions: ['workspace.view', 'storage.private', 'editor.drawing'],
    contributes: {
      activity: { title: name, icon: many ? 'network' : 'pencil-ruler' },
      view: { type: 'collection' },
    },
  };
  const write = (file, data) => writeFileSync(join(dir.path, file), data);
  writeRelease(
    dir.path,
    manifest,
    { script: 'window.mock = true;\r\n' },
    many ? { digest: 'a'.repeat(64), bytes: Buffer.from('test'), index: valid } : undefined
  );
  return { id, write, path: dir.path, verify: () => verifyRelease(dir.path, id) };
}

test('verify the page, registration record and script hash independently', (t) => {
  const f = fixture(t, false);
  assert.equal(f.verify().assets, 0);
  f.write('board.hash', 'stale');
  assert.throws(f.verify, /CSP/);
  f.write('board.package', 'changed');
  assert.throws(f.verify, /plugin ID/);
  f.write('clipo.canvas.sha256', '0'.repeat(64));
  assert.throws(f.verify, /release digest/);
});

test('offline resource lookup requires sorted paths and full, disjoint coverage', (t) => {
  const f = fixture(t);
  assert.equal(f.verify().assets, 2);
  for (const invalid of [
    valid.replace('"a"', '"z"'),
    valid.replace('"b"', '"a"'),
    valid.replace('"a"', '"../a"'),
    valid.replace('2,4', '2,5'),
    valid.replace('2,4', '1,4'),
    valid.replace('2,4', '3,4'),
    valid.replace('2,4', '2,3'),
    valid.replace('2,4', '2,2'),
    valid.replace('2,4', 'x,4'),
    valid + '; extra',
  ]) {
    f.write('drawio_index.rs', invalid);
    assert.throws(f.verify, /resource/);
  }
});

test('internally consistent candidates must still match trusted metadata', (t) => {
  const ref = fixture(t);
  const f = fixture(t);
  assert.equal(compareRelease(ref.path, f.path, f.id).files.length, 5);
  f.write('drawio_index.rs', valid.replace('"b"', '"c"'));
  assert.equal(f.verify().assets, 2);
  assert.throws(() => compareRelease(ref.path, f.path, f.id), /drawio_index.rs/);
  f.write('drawio.package', 'changed');
  assert.throws(() => compareRelease(ref.path, f.path, f.id), /drawio.package/);
  assert.throws(() => verifyRelease(f.path, '../test'), /Unknown/);
});
