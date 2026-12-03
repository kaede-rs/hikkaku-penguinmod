import re, json, os, glob
OUT = os.path.expanduser("~/workspace/pm-src")
REPO = os.path.expanduser("~/workspace/hikkaku-penguin")
exts = json.load(open(f"{OUT}/extensions.json"))

existing_names = set()
for f in glob.glob(f"{REPO}/packages/hikkaku/src/blocks/*.ts"):
    if f.endswith(".test.ts") or "penguinmod-ext" in f or "penguinmod-core" in f: continue
    existing_names |= set(re.findall(r"export const (\w+)", open(f).read()))
# also avoid core-generated names
core_manifest = json.load(open(f"{REPO}/packages/hikkaku/src/blocks/penguinmod-core.manifest.json"))
existing_names |= {m["name"] for m in core_manifest}

RESERVED = {"case","switch","function","return","new","delete","in","of","for","while","do","var","let","const","class","default","extends","super","this","typeof","instanceof","void","yield","static","enum","await","error","name","length","constructor","prototype"}
def camel(s):
    parts = re.split(r"_+", s)
    if not parts or not parts[0]: parts = ["x"] + parts
    name = parts[0][:1].lower() + parts[0][1:] + "".join(p[:1].upper() + p[1:] for p in parts[1:])
    if name in RESERVED: name += "Block"
    return name
def cap(s): return s[:1].upper() + s[1:]

SKIP_IDS = set()
HIKKAKU_OPS = set(open(os.path.expanduser("~/workspace/pm-src/hikkaku-opcodes.txt")).read().split())
used = {}
funcs = []
manifest = []
ids = []
for eid in sorted(exts):
    if eid in SKIP_IDS:
        manifest.append({"id": eid, "skipped": "already provided by hikkaku (dedicated file)", "blocks": []})
        continue
    ids.append(eid)
    v = exts[eid]
    prefix = camel(eid)
    funcs.append(f"\n// ---- Extension: {eid} ({v['folder']}/{v['file']}) ----")
    bl = []
    for b in v["blocks"]:
        full = f"{eid}_{b['opcode']}"
        if full in HIKKAKU_OPS:
            continue  # already provided by hikkaku
        fname = prefix + cap(camel(b["opcode"]))
        if fname in existing_names or fname in used:
            fname = fname + "Ext"
        if fname in used:
            fname = fname + "2"
        used[fname] = full
        bt = (b["blockType"] or "COMMAND").upper()
        params, inputs = [], []
        seen = set()
        for a in b["args"]:
            pn = camel(a["name"].lower() if a["name"].isupper() else a["name"])
            if pn in seen: pn += "2"
            seen.add(pn)
            ty = (a["type"] or "STRING").upper()
            if ty == "BOOLEAN":
                params.append(f"{pn}: Bool"); inputs.append(f"{a['name']}: fromBooleanSource({pn})")
            elif ty in ("NUMBER", "ANGLE", "NOTE"):
                params.append(f"{pn}: Num"); inputs.append(f"{a['name']}: fromPrimitiveSource(InputType.Number, {pn}, 0)")
            else:
                params.append(f"{pn}: Str"); inputs.append(f"{a['name']}: fromPrimitiveSource(InputType.String, {pn}, '')")
            if a.get("menu") and ty != "BOOLEAN":
                # Menu arguments serialize as an `<ext>_menu_<menu>` shadow
                # block (the shape the VM/editor expect), not a plain string
                # input. menuInput keeps reporter blocks pluggable.
                items = (v.get("menus") or {}).get(a["menu"]) or []
                default = a.get("default")
                if default is None and items:
                    default = items[0]
                fallback = json.dumps(str(default) if default is not None else "")
                inputs[-1] = (f"{a['name']}: menuInput({pn}, (v) => "
                              f"menuShadow('{eid}_menu_{a['menu']}', '{a['menu']}', v, {fallback}))")
        branches = b.get("branchCount") or 0
        if bt in ("CONDITIONAL", "LOOP"): branches = max(branches, 1)
        sub_inits, sub_inputs = [], []
        for i in range(branches):
            hn = "handler" if i == 0 else f"handler{i+1}"
            sn = "SUBSTACK" if i == 0 else f"SUBSTACK{i+1}"
            var = f"sub{sn.lower().capitalize()}"
            params.append(f"{hn}: () => void")
            sub_inits.append(f"const {var} = substack({hn})")
            sub_inputs.append(f"...({var} ? {{ {sn}: [Shadow.NoShadow, {var}] }} : {{}})")
        all_inputs = inputs + sub_inputs
        init = "{ inputs: { " + ", ".join(all_inputs) + " } }" if all_inputs else "{}"
        decl = ", ".join(params)
        lines = list(sub_inits)
        if bt in ("HAT", "EVENT"):
            decl2 = (decl + ", " if decl else "") + "stack?: () => void"
            init2 = ("{ inputs: { " + ", ".join(all_inputs) + " }, topLevel: true }") if all_inputs else "{ topLevel: true }"
            lines.append(f"const res = block('{full}', {init2})")
            lines.append("attachStack(res.id, stack)")
            lines.append("return res")
            kind = "hat"
            src = f"/** `{full}` */\nexport const {fname} = ({decl2}) => {{\n  " + "\n  ".join(lines) + "\n}"
        elif bt == "BOOLEAN":
            lines.append(f"return valueBlock<HikkakuBool>('{full}', {init})")
            kind = "boolean"; src = f"/** `{full}` */\nexport const {fname} = ({decl}) => {{\n  " + "\n  ".join(lines) + "\n}"
        elif bt == "REPORTER":
            lines.append(f"return valueBlock<HikkakuNumber | HikkakuString>('{full}', {init})")
            kind = "reporter"; src = f"/** `{full}` */\nexport const {fname} = ({decl}) => {{\n  " + "\n  ".join(lines) + "\n}"
        else:
            lines.append(f"return block('{full}', {init})")
            kind = "command"; src = f"/** `{full}` */\nexport const {fname} = ({decl}) => {{\n  " + "\n  ".join(lines) + "\n}"
        menu_notes = []
        for a in b["args"]:
            if a.get("menu"):
                items = (v.get("menus") or {}).get(a["menu"]) or []
                if items:
                    menu_notes.append(f"{a['name']}: " + ", ".join(json.dumps(i, ensure_ascii=False) for i in items))
        if menu_notes:
            src = src.replace(" */", f" — menu values ({'; '.join(menu_notes)}) */", 1)
        funcs.append(src)
        bl.append({"opcode": full, "name": fname, "kind": kind,
                   "args": [{"name": a["name"], "type": a["type"],
                             **({"menu": a["menu"]} if a.get("menu") else {}),
                             **({"default": a["default"]} if a.get("default") is not None else {}),
                             **({"menuItems": (v.get("menus") or {}).get(a["menu"])}
                                if a.get("menu") and (v.get("menus") or {}).get(a["menu"]) else {})}
                            for a in b["args"]],
                   "branches": branches})
    manifest.append({"id": eid, "folder": v["folder"], "blocks": bl})

header = """import { InputType, Shadow } from 'sb3-types/enum'
import { fromBooleanSource, fromPrimitiveSource, menuInput } from '../core/block-helper'
import { attachStack, block, substack, valueBlock } from '../core/composer'
import type {
  HikkakuBool,
  HikkakuNumber,
  HikkakuString,
  PrimitiveSource,
} from '../core/types'

// GENERATED FILE - do not edit by hand.
// Source: PenguinMod/PenguinMod-Vm src/extensions/* (getInfo() of each
// built-in extension), generated by scripts/penguinmod-gen/gen_ext.py.
// Vanilla Scratch extensions that hikkaku already ships (music, pen,
// text2speech, translate, videoSensing) are not duplicated here.
// Menu arguments are passed as menu shadow blocks via menuInput.
// Doc comments show the serialized opcode as `extension_opcode`; menu
// arguments list their accepted menu values after an em dash.

type Num = PrimitiveSource<HikkakuNumber>
type Str = PrimitiveSource<HikkakuString>
type Bool = PrimitiveSource<HikkakuBool>

// Menu arguments serialize as a `<ext>_menu_<menu>` shadow block holding the
// selected value in a field named after the menu (same shape as the vanilla
// pen/sensing menus). menuInput keeps reporter blocks pluggable and keeps
// this shadow as the obscured default.
const menuShadow = (
  opcode: string,
  field: string,
  value?: string | number | boolean,
  fallback = '',
) =>
  valueBlock<HikkakuString>(opcode, {
    fields: { [field]: [String(value ?? fallback), null] },
    isShadow: true,
  })
"""
open(f"{REPO}/packages/hikkaku/src/blocks/penguinmod-ext.ts", "w").write(header + "\n".join(funcs) + "\n")
json.dump(manifest, open(f"{REPO}/packages/hikkaku/src/blocks/penguinmod-ext.manifest.json", "w"), indent=1)
ids_ts = "// GENERATED: PenguinMod built-in extension ids (PenguinMod-Vm src/extensions).\n"
ids_ts += "export const PENGUINMOD_EXTENSION_IDS: readonly string[] = [\n"
ids_ts += "".join(f"  '{i}',\n" for i in sorted(set(ids) | {m['id'] for m in manifest if 'skipped' not in m}))
ids_ts += "]\n"
open(f"{REPO}/packages/hikkaku/src/core/penguinmod-ids.ts", "w").write(ids_ts)
total = sum(len(m.get("blocks", [])) for m in manifest)
print("extensions generated:", len([m for m in manifest if m.get('blocks')]), "blocks:", total)
