# Hikkaku — PenguinMod fork

This fork adds PenguinMod as an output target to Hikkaku (upstream:
https://github.com/pnsk-lab/hikkaku). Everything else stays compatible:
`new Project()` still emits a vanilla Scratch 3.0 project.

## What changes for PenguinMod

1. **Project format** — `new Project({ target: 'penguinmod' })`
   - `project.json` gains `meta.vm: "0.2.0"` and
     `meta.platform: { name: "PenguinMod", url: "https://penguinmod.com/", version: "stable" }`
     (per https://wiki.penguinmod.com/wiki/Project_file).
   - Top-level `extensionURLs` and `extensionsData` tables are emitted.
   - `project.registerExtension(id, url?, data?)` lists an extension in
     `extensions` and stores its URL/data in those tables.
2. **`.pmp` packing**
   - `packProject(project)` from `hikkaku` returns the zip bytes. The bytes
     are the same container for `.sb3` and `.pmp`; only the file name
     differs — `projectFileName(project)` returns `project.pmp` for
     PenguinMod projects and `project.sb3` otherwise.
   - Vite plugin: `hikkaku({ entry, format: 'pmp' })` emits `project.pmp`
     instead of `project.sb3` on build, and the dev preview serves the
     PenguinMod editor (see Limitations).
3. **PenguinMod-only blocks** — `hikkaku/blocks`.
   - Hand-written, verified subset: `src/blocks/penguinmod.ts` (28 blocks).
   - Everything else is generated (see `PENGUINMOD_BLOCKS.md` for the full
     inventory and `scripts/penguinmod-gen/` for the generator):
     - `src/blocks/penguinmod-core.ts` — 138 functions covering every
       PenguinMod-specific core opcode (PenguinMod-Vm `src/blocks`
       `getPrimitives()`/`getHats()` minus vanilla scratch-vm, minus what
       hikkaku already had), with input/field shapes taken from
       PenguinMod-Blocks `blocks_vertical` definitions and VM `Cast.*`
       argument usage. A few editor-only blocks that exist only in
       PenguinMod-Blocks (switch/case, try/catch, procedures return, ...)
       are included and marked `source: blocks` in the manifest.
     - `src/blocks/penguinmod-ext.ts` — 1,271 functions covering every
       built-in extension in PenguinMod-Vm `src/extensions` (94 extension
       ids parsed from their `getInfo()`), including the PenguinMod-extra
       pen blocks and speech2text. Blocks hikkaku already provided are not
       duplicated. Extension ids are matched by longest prefix when
       collecting a project's `extensions` list, so ids containing `_`
       work.
   The hand-written file covers:
   - Control: `repeatForSeconds`, `waitTick`, `waitSecondsOrUntil`,
     `exitLoop`, `continueLoop`, `decrementCounter`
     (`getCounter` / `incrCounter` / `clearCounter` / `allAtOnce` already
     existed in `control.ts`)
   - Operators: `power`, `notEquals`, `lessOrEquals`, `greaterOrEquals`,
     `xor`, `xnor`, `nand`, `nor`, `join3`, `replaceAll`, `replaceFirst`,
     `substring`, `lerp`, `constrainNumber`, `newLine`, `tabCharacter`,
     `trueBoolean`, `falseBoolean`, `randomBoolean`
   - Motion: `moveStepsBack`, `turnAround`, `pointTowardsXY`
   - Lists: `reverseList`, `listIsEmpty`, `itemExistsInList`

## Usage

```ts
import { Project, packProject } from 'hikkaku'
import { power, repeatForSeconds, whenFlagClicked } from 'hikkaku/blocks'
import { writeFileSync } from 'node:fs'

const project = new Project({ target: 'penguinmod' })
project.stage.run(() => {
  whenFlagClicked(() => {
    repeatForSeconds(2, () => {})
    void power(2, 3)
  })
})

writeFileSync('project.pmp', packProject(project))
```

Runnable example: `examples/penguinmod-simple/`
(`bun install` at the repo root, then `bun run --cwd examples/penguinmod-simple build`
emits `dist/project.pmp`).

## Following upstream

Upstream is active (last checked 2026-12-02). The PenguinMod changes are
mostly additive, so rebase onto upstream instead of merging:

```bash
git fetch upstream
git rebase upstream/main
bun install
bun fmt
bun check
bun typecheck # needs the MoonBit toolchain pinned in .github/workflows/ci.yml
bun run --cwd packages/hikkaku test
bun run --cwd packages/testing test
bun run --cwd packages/moonscratch test
```

Conflicts usually land in `packages/hikkaku/src/core/project.ts`,
`src/core/pack.ts`, `src/vite/index.ts`, and `src/blocks/index.ts`. Keep the
upstream structure and re-apply the `target: 'penguinmod'` branches rather
than moving the fork's code around.

If upstream changes core blocks, opcodes, or an extension `getInfo()`,
regenerate the block files (the scripts read a local `~/workspace/pm-src`
dump; see `scripts/penguinmod-gen/README.md`):

```bash
python3 scripts/penguinmod-gen/parse_defs.py
python3 scripts/penguinmod-gen/gen_core.py
python3 scripts/penguinmod-gen/parse_ext.py
python3 scripts/penguinmod-gen/gen_ext.py
bun run ref:build
```

## Verification status (2026-12-03)

- Unit/serialization tests cover the PenguinMod core: `meta.vm`,
  `meta.platform`, `extensionURLs`/`extensionsData`, and `.pmp` packing
  (the zip is unpacked and its `project.json` compared) in
  `src/core/project.test.ts` and `src/core/pack.test.ts`.
- The same script logic as the generated verification project
  (`power(2,3)` → variable, a menu-valued math operation `6 × 7` → variable,
  then a say) was recreated by hand in the live PenguinMod editor at
  https://studio.penguinmod.com/ and ran correctly: monitors showed
  `pow = 8`, `menu = 42`, and the say bubble rendered, with no error dialog.
- Direct `.pmp` load verified 2026-12-03: the generated verification
  project (`power` + menu-valued `blockly2math` operation, monitors on)
  was loaded through the editor's File > Load dialog in a local browser
  and ran with `pow = 8`, `menu = 42` and no errors. (The automated cloud
  browser used earlier could not operate the editor's hidden file input,
  which is why this step was done by hand.)

## Limitations

- The Vite dev preview serves the PenguinMod editor
  (https://studio.penguinmod.com/) when `format: 'pmp'` (override with the
  plugin's `editor: 'scratch' | 'penguinmod'` option). Before this fork's
  fix it always embedded the vanilla Scratch GUI.
- Generated functions are verified by build tests (every function is
  called and its opcode checked, the built block graph is checked for
  internal consistency — every input/next/parent reference resolves —
  see `penguinmod-all.test.ts`), by typecheck, and by execution tests of
  PenguinMod-target projects in `packages/testing`. Argument shapes come
  from static parsing of upstream sources. Known simplifications:
  - Editor-internal helper blocks are not generated: menu shadows
    (`*_menu`) as standalone blocks, `argument_*`, `extension_*`,
    expandable-mutator helpers. Menu *arguments* of extension blocks are
    generated properly: they serialize as `<ext>_menu_<menu>` shadow
    blocks (451 arguments), with reporter blocks still pluggable.
  - `gameutils` and `jg_nineslices` are empty files upstream, and
    `pmInlineBlocks` legitimately has zero blocks.
  - Mutator-managed state (procedures declarations, switch/case internals)
    is serialized as plain blocks.
- Third-party extensions from PenguinMod's online extension library are not
  built in; load them with `project.registerExtension(id, url)`.
