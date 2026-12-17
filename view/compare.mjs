import { Buffer } from 'node:buffer';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const hash = (bytes, format = 'hex') => createHash('sha256').update(bytes).digest(format);

export function checkIndex(index, length) {
  // Parse only the tuple literals emitted by the asset extractor. The host
  // looks up paths by binary search and slices bytes using these offsets.
  if (!index.startsWith('&[') || !index.endsWith(']')) throw Error('Invalid resource index');
  let previous = '';
  const spans = index
    .slice(2, -1)
    .split(',\n')
    .map((row) => {
      const tuple = /^\("([^"\\]+)","([^"\\]+)",(\d+),(\d+)\)$/.exec(row);
      if (!tuple) throw Error('Invalid resource tuple');
      const [, path, , start, end] = tuple;
      if (
        Buffer.compare(Buffer.from(path), Buffer.from(previous)) <= 0 ||
        path.split('/').some((part) => !part || part === '.' || part === '..')
      ) {
        throw Error('Invalid resource path');
      }
      previous = path;
      return [Number(start), Number(end)];
    });
  let offset = 0;
  for (const [start, end] of spans.sort((a, b) => a[0] - b[0])) {
    if (start !== offset || end <= start || end > length) throw Error('Invalid resource offsets');
    offset = end;
  }
  if (offset !== length) throw Error('Incomplete resource index');
  return spans.length;
}

// Consistency is independent of publisher trust. A release must still match
// the application's own pins before any of these bytes can be loaded.
export function verifyRelease(directory, id) {
  if (!['clipo.canvas', 'clipo.drawio'].includes(id)) throw Error('Unknown drawing plugin');
  const multi = id === 'clipo.drawio';
  const prefix = multi ? 'drawio' : 'board';
  const files = [id + '.clipoview', id + '.sha256', prefix + '.package', prefix + '.hash'];
  if (multi) files.push('drawio_index.rs');
  const read = (name) => readFileSync(join(directory, name));
  const bytes = read(files[0]);
  const sha256 = hash(bytes);
  if (sha256 !== read(files[1]).toString()) throw Error('Inconsistent release digest');
  const record = read(files[2]);
  const header = bytes.subarray(0, bytes.indexOf(10)).toString();
  if (
    !header.startsWith('<!-- ') ||
    !header.endsWith(' -->') ||
    JSON.parse(header.slice(5, -4)).id !== id ||
    !record.subarray(0, Buffer.byteLength(header) + 1).equals(Buffer.from(header + '\n'))
  ) {
    throw Error('Inconsistent plugin ID');
  }
  let assets = 0;
  if (multi) {
    if (!record.equals(bytes.subarray(0, record.length))) throw Error('Inconsistent entry page');
    assets = checkIndex(read(files[4]).toString(), bytes.length - record.length);
  } else if (!record.toString().endsWith('<!-- ' + sha256 + ' -->')) {
    throw Error('Inconsistent page digest');
  }
  const page = (multi ? record : bytes).toString();
  const start = page.indexOf('<script>');
  const end = page.lastIndexOf('</script>');
  if (
    start < 0 ||
    end <= start + 8 ||
    hash(page.slice(start + 8, end).replace(/\r\n?/g, '\n'), 'base64') !== read(files[3]).toString()
  ) {
    throw Error('Inconsistent CSP script hash');
  }
  return { id, sha256, files, assets };
}

// The reference must come from an independently trusted application build.
// No HTML, JavaScript or Rust resource index is evaluated during comparison.
export function compareRelease(reference, candidate, id) {
  const release = verifyRelease(reference, id);
  for (const file of release.files) {
    const expected = readFileSync(join(reference, file));
    const actual = readFileSync(join(candidate, file));
    if (!expected.equals(actual)) throw Error('Release mismatch: ' + file);
  }
  return release;
}
