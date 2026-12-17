import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { buildView, packView } from './view/index.mjs';

const manifest = {
  id: 'clipo.canvas',
  name: 'Excalidraw',
  version: '1.4.0',
  apiVersion: 1,
  permissions: ['workspace.view', 'storage.private', 'editor.drawing'],
  contributes: {
    activity: { title: 'Excalidraw', icon: 'pencil-ruler' },
    view: { type: 'collection' },
  },
};
const script = 'window.example = "$&";\r\n';
const hash = (input, format = 'hex') => createHash('sha256').update(input).digest(format);

test('single-page installation retains the template and pins the complete page', () => {
  const view = buildView(manifest, { script, css: 'body{display:grid}', legacy: true });
  const { bytes, sha256 } = packView(view);
  assert.equal(bytes.toString(), view.page);
  assert.equal(sha256, hash(bytes));
  assert.ok(view.record.endsWith('<!-- ' + sha256 + ' -->'));
  assert.ok(!view.record.includes(script));
  const body = view.page.split('<script>')[1].split('</script>')[0];
  assert.ok(body.startsWith(script));
  assert.equal(view.scriptHash, hash(body.replace(/\r\n?/g, '\n'), 'base64'));
  assert.throws(() => packView(view, Buffer.of(1)));
});
test('resource bundles require the complete asset section and pin its bytes', () => {
  const view = buildView(manifest, { script, resourceDigest: hash('archive') });
  assert.throws(() => packView(view));
  assert.throws(() => packView(view, Buffer.alloc(0)));
  const assets = Buffer.of(0, 255, 128);
  const { bytes, sha256 } = packView(view, assets);
  assert.deepEqual(bytes, Buffer.concat([Buffer.from(view.record), assets]));
  assert.notEqual(sha256, packView(view, Buffer.of(0, 255, 129)).sha256);
});
test('reject invalid metadata, new grants, inline escapes and oversized records', () => {
  for (const change of [
    { permissions: [...manifest.permissions, 'network'] },
    { id: '../bad' },
    { version: '01.2.3' },
    { apiVersion: 2 },
    { name: '-->' },
    { contributes: { ...manifest.contributes, view: { type: 'standalone' } } },
    {
      contributes: {
        ...manifest.contributes,
        activity: { title: '测'.repeat(22), icon: 'network' },
      },
    },
  ])
    assert.throws(() => buildView({ ...manifest, ...change }, { script }));
  for (const change of [
    { script: '</SCRIPT>' },
    { css: '</style>' },
    { resourceDigest: '123' },
    { script: 'x'.repeat(262144), resourceDigest: hash('archive') },
  ]) {
    assert.throws(() => buildView(manifest, { script, ...change }));
  }
});
test('original strokes and existing scenes remain readable without replacing Draw.io hooks', () => {
  const codec = readFileSync(new URL('./view/legacy-v1.js', import.meta.url), 'utf8');
  const window = {};
  runInNewContext(codec, { window });
  const stroke = window.decodeDrawing('{"version":1,"lines":[[[3,4],[1,6]]]}').elements[0];
  assert.equal(stroke.type, 'freedraw');
  assert.equal(JSON.stringify(stroke.points), '[[0,0],[-2,2]]');
  assert.throws(() => window.decodeDrawing('{"version":1,"lines":[[[null,0]]]}'));
  const v2 = '{"type":"excalidraw","version":2,"elements":[],"files":{}}';
  assert.equal(window.encodeDrawing(window.decodeDrawing(v2)), v2);
  const xml = (value) => value;
  const other = { decodeDrawing: xml, encodeDrawing: xml, emptyDrawing: xml };
  runInNewContext(codec, { window: other });
  assert.deepEqual(Object.values(other), [xml, xml, xml]);
});
