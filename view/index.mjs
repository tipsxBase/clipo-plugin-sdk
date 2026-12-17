import { Buffer } from 'node:buffer';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

const hash = (data, encoding = 'hex') => createHash('sha256').update(data).digest(encoding);
const shell = readFileSync(new URL('./shell.html', import.meta.url), 'utf8');
const legacyCodec = readFileSync(new URL('./legacy-v1.js', import.meta.url), 'utf8');
const icons = ['pencil-ruler', 'network', 'calendar', 'panels-top-left'];
const permissions = ['workspace.view', 'storage.private', 'editor.drawing'];

function header(manifest) {
  const json = JSON.stringify(manifest);
  const info = JSON.parse(json);
  const { id, name, version, apiVersion, contributes } = info;
  const { activity, view } = contributes ?? {};
  if (
    Object.keys(info).length !== 6 ||
    typeof id !== 'string' ||
    !/^[a-z][a-z0-9-]*(\.[a-z][a-z0-9-]*)+$/.test(id) ||
    typeof name !== 'string' ||
    !name.trim() ||
    typeof version !== 'string' ||
    !/^\d+\.\d+\.\d+$/.test(version) ||
    version.split('.').some((part) => String(Number(part)) !== part || Number(part) > 4294967295) ||
    apiVersion !== 1 ||
    JSON.stringify(info.permissions) !== JSON.stringify(permissions) ||
    view?.type !== 'collection' ||
    Object.keys(view).length !== 1 ||
    Object.keys(contributes).length !== 2 ||
    typeof activity?.title !== 'string' ||
    !activity.title.trim() ||
    Buffer.byteLength(activity.title) > 64 ||
    Object.keys(activity).length !== 2 ||
    !icons.includes(activity.icon) ||
    /\p{Cc}/u.test(name + activity.title) ||
    /[<>]/.test(json)
  )
    throw Error('Invalid drawing manifest');
  return '<!-- ' + json + ' -->\n';
}

export function buildView(manifest, { script, css = '', legacy = false, resourceDigest }) {
  if (!script.trim() || /<\/script/i.test(script) || /<\/?(?:style|script)/i.test(css)) {
    throw Error('Unsafe inline asset');
  }
  if (
    resourceDigest !== undefined &&
    (typeof resourceDigest !== 'string' || !/^[a-f0-9]{64}$/.test(resourceDigest))
  ) {
    throw Error('Invalid resource digest');
  }
  const template =
    header(manifest) + shell.replace('/*__CLIPO_CODEC__*/', () => (legacy ? legacyCodec : ''));
  const page = template
    .replace('<style>', () => '<style>' + css)
    .replace('<script>', () => '<script>' + script + '\n');
  const body = page.slice(page.indexOf('<script>') + 8, page.lastIndexOf('</script>'));
  const scriptHash = hash(body.replace(/\r\n?/g, '\n'), 'base64');
  // Keep the v1 installation record stable. A single page records its digest,
  // while Draw.io records the entry page plus the original WAR digest.
  const record =
    (resourceDigest ? page : template) + '\n<!-- ' + (resourceDigest ?? hash(page)) + ' -->';
  if (Buffer.byteLength(record) > 256 * 1024) throw Error('Oversized installation record');
  return { page, record, scriptHash };
}

export function packView(view, resources) {
  const multiple = view.record.startsWith(view.page + '\n<!-- ');
  if (multiple !== (resources !== undefined) || (multiple && !resources.byteLength)) {
    throw Error('Mismatched view resources');
  }
  const entry = Buffer.from(multiple ? view.record : view.page);
  if (entry.byteLength + (resources?.byteLength ?? 0) > 128 * 1024 * 1024)
    throw Error('Oversized view');
  const bytes = multiple ? Buffer.concat([entry, resources]) : entry;
  return { bytes, sha256: hash(bytes) };
}
