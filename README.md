# DCC Buddy Studio

Local-first, agent-native creative workspace. This initial bounded vertical slice
uses DCC Compute for procedural material baking, curve sweep, and UV/tangent-aware
mesh reduction. Three.js is the viewport and glTF transport, not the geometry
solver. The resulting GLB/USDA plus PNG textures remain editable in other DCCs
and game engines.

## Scope

- Local recipe document with immutable revision IDs, undo/redo, explicit stale-edit
  rejection, JSON save/open, and re-computation of the selected revision.
- Browser: verified-capability Compute WASM in an isolated worker; WebGPU/WebGL2
  viewports, live texture maps, source/result geometry, actual measured LOD receipt.
- Native: explicit local Compute CLI invocation using the same operation contracts;
  headless JSON outputs. No native HTTP command bridge.
- GLB export and real GLTFLoader reopen; editable USD stage and texture files;
  a content-addressed handoff manifest (format, axis, unit, revision, SHA-256).
  Current browser export is a local new-asset handoff: expected_previous_revision
  is null, deliberately not permission to overwrite a host project.
- No CueMesh service is necessary for local computation. External app launch,
  permissions, provisioning, and cross-node actions belong to the CueMesh
  #297 App Registry / #274 Provider SDK; Desktop #371 is the shared management
  surface. Studio will not implement a parallel registry, scheduler, or grants.

## Run locally with the pinned Compute proof bundle

Use Node 22+ and a supported npm version. The npm lockfile pins Three.js 0.187.0.
The Compute binaries are not committed. This first local proof is pinned to
DCC Compute 7ab2babe9374b1b18ac02e49133721dc547aa2a7 plus the existing temporary
WASM demo ABI and wasm32 sweep-timing patches; they **are not a released SDK**.
See compute-provenance.json for file identities and SHA-256. Obtain the validated
proof bundle from the Compute SDK owner or the previous local proof directory.
Do not accept other binaries by editing checksums merely to bypass verification.

```sh
npm ci
npm test
npm run stage:kernel -- <proof-root> wasm
npm run build:wasm
npm run serve
```

Open the loopback URL printed by the server. Select parameters, Run, inspect the
actual receipt, and export. Use Save Recipe / Open Recipe for local scene documents.
Undo and redo select existing revision IDs; Run recomputes the selection. The UI
refuses export when the displayed result belongs to a different recipe revision.
The static server binds only loopback and serves only the built workspace.

For native-only execution on Windows:

```sh
npm run stage:kernel -- <proof-root> native
npm run build:native
# Optional: pass the locally saved scene-recipe.json
npm run build:native -- scene-recipe.json
```

Native output: out/native/recipe.json and result.json. The native executable
is selected by locked feature, verified by SHA, and accepts only this workflow's
three operation names with typed JSON. It is not an arbitrary shell executor.
There is no native viewport or native GLB exporter in this slice.

For cross-backend and actual browser verification on Windows, stage both variants:

```sh
npm run stage:kernel -- <proof-root> all
npm run test:parity
npm run build:wasm
node scripts/browser-test.mjs
```

Use STUDIO_CHROME to select a separate installed Chrome binary if necessary.
Browser verification launches its own temporary profile and loopback server,
checks real GLB re-open, revision edit/undo/redo and handoff artifact hashes,
and writes evidence to out/browser/. It closes only processes it started.

## Build boundary and next steps

Source/build tooling is reproducible against the identified artifact digests,
not yet a clean-from-Git build of the complete Compute SDK; the SDK owner must
publish a supported WASM ABI and platform timer fix. Then change the lock to
official per-feature artifacts and keep native/WASM/SDK fixture parity.
A clean install must not depend on a private developer directory. The local
proof path is supplied explicitly, never hardcoded.

The first fixture is a static 2 m limestone pillar, 288 source triangles.
Requested 216 triangles (75% target); actual default 266 (work_budget), not a
target-reached result. A radius/height edit produced 254 triangles and changed
normal map digest; no claim of general decimation quality, animation, physics,
or production host integration. Native Godot source reimport/local override
and rollback were independently proven in the preceding PC8 prototype; this
workspace does not yet automate that external host operation. The existing
Compute #36 revision contract and artifact-handoff route should own receiving
host update and explicit expected-revision checks. The next step is signed/
verified SDK release consumption, then the cross-app provider after #274/#297.
