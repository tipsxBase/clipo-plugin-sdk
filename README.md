# Clipo Plugin SDK

Node.js 24.18 and pnpm 9.14.4. Run `pnpm test` to exercise the text example, editor shell, legacy decoder and release verification. Run `pnpm build` for the local line-count example. Build only trusted sources. Clipo retains authority over all permissions and accepted releases.

Keep this directory next to `clipo-plugin-excalidraw` and `clipo-plugin-drawio`. They link to this package for local builds. No registry or publishing step is required.

## CLPX local package contract

A `.clpx` file is a ZIP32 archive. Run `unzip -t example.line-count.clpx` to check the compressed data and `unzip -l example.line-count.clpx` to inspect its files. Use the [SDK writer](archive.mjs) to create the archive. Simply renaming a JS file or an HTML page cannot convert it.

| Path | Contents |
| --- | --- |
| `manifest.json` | Required single-line UTF-8 JSON, up to 16 KiB. The existing ID, name, version, API version, permissions and optional contributions apply. |
| `main.js` | Text, standalone or collection scripts. A standalone function expression, without the legacy manifest comment. |
| `index.html` | Official drawing editors only. The entry page, without the legacy manifest comment. |
| `assets/` | Optional individual files for an official editor, addressed relative to its resource root. Draw.io includes the license and its frame here. |

Exactly one entry is required. Use ordinary nonempty files with Deflate, contiguous local records in central directory order, no directory entries, encryption, descriptors, extras or comments. Paths use ASCII letters, digits, space, underscore, comma, parentheses, dash, period and forward slash. Paths must be unique ignoring ASCII case, at most 512 bytes and relative. No empty components or components ending in a space or period. Compressed and unpacked sizes are each limited to 128 MiB, with at most 4,096 files. A script including its restored header must fit 256 KiB.

The SDK writes a fixed timestamp and stable asset order. The host checks CRCs and reconstructs existing runtime bytes in memory. Text uses the selectedText policy. Official views must still match a reviewed SHA-256, including every asset. ZIP metadata and CRC do not grant permissions. Installation starts disabled. The signed catalog distributes CLPX files for text and official drawing packages. Legacy JS and .clipoview imports remain available.

## Standalone workspace views

Node.js 24 builds third-party tools without installing dependencies. Use only trusted sources when running build scripts. On macOS, import the resulting file from **Settings → Plugins → Plugin catalog → Import plugin package**. Check the identity and permission under **Installed**, then enable it. Workspace views are currently local only. The online text submission flow cannot publish them.

```sh
node --test workspace.check.mjs
node build-checklist.mjs
unzip -t example.checklist.clpx
```

[checklist.ts](checklist.ts) implements **任务清单 1.1.0**. Enable it again after updating. Temporary 1.0.0 tasks cannot be migrated. Open the tool to create a default list or reopen the most recently modified one. Add a task with Return, check it, duplicate the list, then clear completed items in the copy. Reopen to verify both lists. The sample saves only the task array. Pending input is lost when you change lists or close the view.

### Build a new tool

Use [workspace.ts](workspace.ts) for the types and [workspace.mjs](workspace.mjs) for `packWorkspace(manifest, handler)`, which returns the archive bytes. Copy [build-checklist.mjs](build-checklist.mjs) and update the source import. Keep `archive.mjs` and `text.ts` beside these files. Replace the example identity, tests and handler. Pick a lowercase dotted ID outside `clipo.*` and increment the numeric version before installing changed code. Switching versions always requires approval again.

Choose exactly one combination and keep permissions in the order shown.

| `contributes.view.type` | `permissions` | Lifetime |
| --- | --- | --- |
| `standalone` | `["workspace.view"]` | In memory until closed, disabled or replaced |
| `collection` | `["workspace.view", "storage.private"]` | Encrypted local records managed by Clipo |

Omit `contributes.activity` to group the tool under Extensions, or provide a title up to 64 UTF-8 bytes and one of `panels-top-left`, `pencil-ruler`, `calendar` or `network`. A view has no clipboard, note, file, network or native UI capability. The host never evaluates third-party JavaScript in its own document.

The synchronous handler receives `{ state, action, values }`. On load, `action` is null and `values` is empty. State starts at null for a new record or temporary session. Existing records load their saved JSON. Each button or checkbox submits its key as `action` along with current input strings and the prior state. Return `{ state, blocks }`. Each call starts a new sandbox. Do not capture external variables, import runtime modules or return promises. Return input values in fields to preserve drafts across actions. The first button submits on Return.

### Collection storage

Clipo handles search, sorting, pagination, selection, creation, renaming, duplication and deletion. Your script receives only the selected state and event data. It cannot enumerate other records or choose their keys. Rendering never writes state. On an action the host reloads the saved state and checks the record revision and authorization before committing the validated result. Initialize defaults on every null input. Keep drafts out of `state`. A failed save leaves the prior result and form available. Reload on revision conflict before repeating the action.

Each ID and approved installed-content digest has a separate 20 MiB quota. Disabling or uninstalling preserves data. Reinstalling identical content and approving it again restores access. Other versions start in their own scope. Rolling back and enabling a previous version restores its scope.

### Host controls

| Block type | Required data |
| --- | --- |
| heading, text | text displayed literally, at most 8 KiB |
| field | key, label and value up to 2,048 UTF-16 code units |
| button | key and label |
| check | key, label and checked boolean |
| list | items array of up to 100 strings, each at most 1 KiB |

Keys must be unique across controls, start with an ASCII letter and contain only ASCII letters, digits, underscores and hyphens, up to 64 characters. Labels are non-empty and at most 1 KiB. Return 1–128 blocks, including up to 16 fields. State is limited to 64 KiB of JSON. Source with restored manifest, serialized input and response are each limited to 256 KiB. The worker has a 16 MiB JS heap and a 750 ms execution budget. Invalid frames and timeouts preserve the previous result for retry.

## Official drawing editors

The [drawing SDK](view/index.mjs) is dependency-free on Node.js 24. Copy the entire `view/` directory together with `archive.mjs`, `text.ts`, `view.check.mjs` and `release.check.mjs` and run `node --test view.check.mjs release.check.mjs`. Keep the HTML and decoder bytes unchanged, including line endings, for an existing release.

- Implement [DrawingAdapter](view/index.d.mts) on the editor window. Resolve `mountEditor` after loading the initial scene. Emit changes for the current drawing only. Return a PNG preview from `renderDrawing`. A frame-based editor can use `syncEditor` to flush pending edits before switching records.
- For the two official editors, call [writeRelease](view/release.mjs) in a dedicated build output directory. It writes the .clpx file, legacy package, legacy checksum, installation record, CSP hash and optional asset index, then rechecks the result. The Draw.io extractor must provide the ordered bytes, the index as text and the verified WAR digest. Keep the output directory separate from the trusted baseline.

  ```js
  import { writeRelease } from './view/release.mjs';

  writeRelease(output, canvasManifest, { script: bundledScript, css });
  writeRelease(output, drawioManifest, { script: '\n' + adapter }, {
    bytes: offlineAssets, index: assetIndex, digest: warDigest,
  });
  ```

- The lower-level call `buildView(manifest, { script, css, legacy: true })` takes a trusted, self-contained script and stylesheet. Both current releases retain the v1 stroke decoder. The decoder leaves existing Draw.io XML hooks intact. The shared page handles host IPC, autosave, conflict handling and note previews.
- For Excalidraw, `packView(view)` returns the page bytes and their SHA-256. For Draw.io, supply the pinned WAR digest as `resourceDigest` in `buildView`, then use `packView(view, assets)` with the ordered offline asset bytes. Keep the matching resource index with the release. The resulting `sha256`, the installation `record` and the CSP `scriptHash` serve different purposes.
- [verifyRelease](view/compare.mjs) accepts an output directory and editor ID. It recomputes package and inline script hashes, checks the installation record and checks that Draw.io lookup paths are sorted and distinct. Byte ranges must cover the complete asset payload with no gaps or overlaps. A consistent candidate can still differ from the official release.
- To check an extraction against a trusted build, call [compareRelease](view/compare.mjs) with the original Cargo output directory, the candidate output directory and either `clipo.canvas` or `clipo.drawio`. It compares the complete package, checksum, installation record, script hash and, for Draw.io, the asset index. It reads the files without running the candidate. A match establishes byte compatibility for this release only. Test upgrades and recovery separately in an isolated profile.

## Compatible editor builds

`writeEditorPair` writes the original fallback to `dist/bundled/` and the accessible patch release to `dist/`. Keep the same drawing formats and grants. Check the fallback against the previous host pins before delivery.
