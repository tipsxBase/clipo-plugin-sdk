import type { DrawingManifest } from './index.mjs';
import type { EditorId, Release } from './compare.mjs';

export function writeRelease(
  directory: string,
  manifest: DrawingManifest & { id: EditorId },
  source: { script: string; css?: string },
  assets?: { bytes: Uint8Array; index: string; digest: string }
): Release;
export function writeEditorPair(
  directory: string,
  manifest: DrawingManifest & { id: EditorId },
  fallbackVersion: string,
  source: { script: string; css?: string },
  assets?: { bytes: Uint8Array; index: string; digest: string }
): Release;
