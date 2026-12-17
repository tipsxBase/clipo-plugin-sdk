export type EditorId = 'clipo.canvas' | 'clipo.drawio';
export interface Release {
  id: EditorId;
  sha256: string;
  files: string[];
  assets: number;
}
export function verifyRelease(directory: string, id: EditorId): Release;
export function compareRelease(reference: string, candidate: string, id: EditorId): Release;
export function checkIndex(index: string, length: number): number;
