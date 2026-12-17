import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { packPage } from '../archive.mjs';
import { buildView, packView } from './index.mjs';
import { checkIndex, verifyRelease } from './compare.mjs';

// Only the official build tools supply these inputs. Keep file names aligned
// with the host. The editor ID must never become an unchecked output path.
export function writeRelease(directory, manifest, source, assets) {
  const { id } = manifest;
  const multi = id === 'clipo.drawio';
  if (!multi && id !== 'clipo.canvas') throw Error('Unknown drawing plugin');
  if (multi !== Boolean(assets)) throw Error('Unexpected asset layout');
  if (multi) checkIndex(assets.index, assets.bytes.length);
  const prefix = multi ? 'drawio' : 'board';
  const view = buildView(manifest, {
    script: source.script,
    css: source.css,
    legacy: true,
    resourceDigest: assets?.digest,
  });
  const { bytes, sha256 } = packView(view, assets?.bytes);
  mkdirSync(directory, { recursive: true });
  const write = (file, data) => writeFileSync(join(directory, file), data);
  // Keep the old outputs for existing clients. The ZIP has one standalone
  // manifest, a page without the old manifest comment and named asset files.
  const files = new Map();
  if (assets) {
    for (const [, name, start, end] of assets.index.matchAll(/\("([^"]+)","[^"]+",(\d+),(\d+)\)/g)) {
      files.set(name, assets.bytes.subarray(Number(start), Number(end)));
    }
  }
  const page = multi ? view.record : view.page;
  write(id + '.clpx', packPage(manifest, page.slice(page.indexOf('\n') + 1), files));
  write(id + '.clipoview', bytes);
  write(id + '.sha256', sha256);
  write(prefix + '.package', view.record);
  write(prefix + '.hash', view.scriptHash);
  if (multi) write('drawio_index.rs', assets.index);
  return verifyRelease(directory, id);
}

// Preserve the reviewed fallback verbatim. Only the patch release adds a
// named landmark to let screen readers distinguish the drawing surface.
export function writeEditorPair(directory, manifest, fallbackVersion, source, assets) {
  writeRelease(join(directory, 'bundled'), { ...manifest, version: fallbackVersion }, source, assets);
  const label = JSON.stringify(manifest.name);
  const landmark = `(() => {
  const editor = document.getElementById('editor');
  editor.setAttribute('role', 'region');
  editor.setAttribute('aria-label', ${label});
})();\n`;
  return writeRelease(directory, manifest, { ...source, script: landmark + source.script }, assets);
}
