# PenguinMod block generation

The generated files (`packages/hikkaku/src/blocks/penguinmod-core.ts`,
`penguinmod-ext.ts`, their `*.manifest.json`, and
`packages/hikkaku/src/core/penguinmod-ids.ts`) come from these scripts.

Inputs: a source dump of PenguinMod's repos at `~/workspace/pm-src/files/`
(`pmvm-blocks/`, `vanilla-blocks/`, `pmblocks/`, `pmvm-ext/`), fetched with
`fetch3.py` through the GitHub connector (fetched code is read as text only,
never executed), plus `~/workspace/pm-src/hikkaku-opcodes.txt` (opcodes
hikkaku already provides, from grep over `src/blocks`).

Run order:

```bash
python3 parse_defs.py   # writes blockdefs2.json, pmvm.json, core-diff.json
python3 gen_core.py     # writes penguinmod-core.ts + manifest
python3 parse_ext.py    # writes extensions.json
python3 gen_ext.py      # writes penguinmod-ext.ts + manifest, penguinmod-ids.ts
```

Paths inside the scripts point at the workspace used for the original
generation; adjust the constants at the top of each file to re-run elsewhere.
