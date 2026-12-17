/** The host owns the sidebar, current document identity, storage and note commits. */
export interface DrawingAdapter<Scene> {
  mountEditor(initial: Scene, change: (next: Scene) => void): Promise<void>;
  renderDrawing(scene: Scene): Promise<string>;
  emptyDrawing(): Scene;
  decodeDrawing(serialized: string): Scene;
  encodeDrawing(scene: Scene): string;
  syncEditor?(): Promise<boolean>;
}
export interface DrawingManifest {
  id: string;
  name: string;
  version: string;
  apiVersion: 1;
  permissions: ['workspace.view', 'storage.private', 'editor.drawing'];
  contributes: {
    activity: { title: string; icon: 'pencil-ruler' | 'network' | 'calendar' | 'panels-top-left' };
    view: { type: 'collection' };
  };
}
export interface ViewPayload {
  /** Exact menu and permission metadata, including the digest for installed records. */
  record: string;
  /** CSP script hash, base64. */
  scriptHash: string;
  page: string;
}
export function buildView(
  manifest: DrawingManifest,
  options: {
    script: string;
    css?: string;
    legacy?: boolean;
    resourceDigest?: string;
  }
): ViewPayload;
export function packView(
  view: ViewPayload,
  resources?: Uint8Array
): { bytes: Uint8Array; sha256: string };
