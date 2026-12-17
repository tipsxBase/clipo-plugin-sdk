import { validate, type TextManifest } from './text.ts';

export interface RegistryEntry extends TextManifest {
  readonly publisher: string;
  readonly url: string;
  readonly sha256: string;
}

export function compareVersions(a: string, b: string) {
  const left = a.split('.').map(Number);
  const right = b.split('.').map(Number);
  return left[0] - right[0] || left[1] - right[1] || left[2] - right[2];
}

export function parseCatalog(
  value: unknown,
  allowed: (row: RegistryEntry) => boolean
): RegistryEntry[] {
  if (!Array.isArray(value)) throw Error('Invalid catalog');
  const ids = new Set<string>();
  return value.map((row) => {
    if (!row || typeof row !== 'object' || Array.isArray(row)) throw Error('Invalid entry');
    const { publisher, url, sha256, ...manifest } = row;
    validate(manifest as TextManifest);
    if (
      ids.has(row.id) ||
      typeof publisher !== 'string' ||
      publisher !== row.id.split('.')[0] ||
      typeof url !== 'string' ||
      typeof sha256 !== 'string' ||
      !/^[a-f0-9]{64}$/.test(sha256) ||
      !allowed(row)
    )
      throw Error('Invalid catalog entry');
    ids.add(row.id);
    return row;
  });
}
