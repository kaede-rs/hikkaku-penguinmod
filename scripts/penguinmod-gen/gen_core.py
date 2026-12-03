import re, json, os
OUT = os.path.expanduser("~/workspace/pm-src")
REPO = os.path.expanduser("~/workspace/hikkaku-penguin")

defs = json.load(open(f"{OUT}/blockdefs2.json"))
pmvm = json.load(open(f"{OUT}/pmvm.json"))
diff = json.load(open(f"{OUT}/core-diff.json"))
blocks_only = json.load(open(f"{OUT}/blocks-only.json"))
hikkaku_ops = set(open(f"{OUT}/hikkaku-opcodes.txt").read().split())

# existing exported function names in hikkaku blocks (avoid collisions)
existing_names = set()
import glob
for f in glob.glob(f"{REPO}/packages/hikkaku/src/blocks/*.ts"):
    if f.endswith(".test.ts") or f.endswith("penguinmod-core.ts"): continue
    existing_names |= set(re.findall(r"export const (\w+)", open(f).read()))

MANUAL = {
    "control_javascript_command": {"args": [{"type": "input_value", "name": "JS", "check": None}], "extensions": ["shape_statement"]},
    "operator_javascript_output": {"args": [{"type": "input_value", "name": "JS", "check": None}], "extensions": ["output_string"]},
    "operator_javascript_boolean": {"args": [{"type": "input_value", "name": "JS", "check": None}], "extensions": ["output_boolean"]},
    "event_whenjavascript": {"args": [{"type": "input_value", "name": "JS", "check": None}], "extensions": ["shape_hat"]},
}

skip_re = re.compile(r"(_menu$|_menusprites$|_menu_|^argument_|^extension_|expandable|checkbox|_declaration$|inline_stack_output|fingeroptions|scrolldirections|fulltouching|touchingobjectmenu|broadcast_menu)")
targets = []
for op in diff["missing"]:
    targets.append((op, "vm"))
for op in blocks_only:
    if skip_re.search(op): continue
    if op in diff["missing"]: continue
    targets.append((op, "blocks"))

RESERVED = {"case","switch","function","return","new","delete","in","of","for","while","do","var","let","const","class","default","extends","super","this","typeof","instanceof","void","yield","static","enum","await","error","name","length","constructor","prototype"}
def camel(s):
    parts = re.split(r"_+", s)
    name = parts[0] + "".join(p[:1].upper() + p[1:] for p in parts[1:])
    if name in RESERVED:
        name += "Block" if name != "error" else "Value"
        if name == "errorBlock": name = "errorValue"
    return name

used_names = {}
def fname_for(opcode):
    prefix, rest = opcode.split("_", 1)
    name = camel(rest)
    if name in existing_names or name in used_names:
        name = camel(prefix + "_" + rest)
    if name in used_names:
        name = name + "Pm"
    used_names[name] = opcode
    return name

def resolve_type(opcode, arg):
    name = arg["name"]
    check = arg.get("check")
    casts = (pmvm.get(opcode) or {}).get("casts") or {}
    if check == "Boolean" or casts.get(name) == "toBoolean":
        return "bool"
    if check == "Number" or casts.get(name) == "toNumber":
        return "num"
    if check == "String" or casts.get(name) == "toString":
        return "str"
    if name in ("TEXT", "STRING", "MESSAGE", "JS", "REGEX", "FORMAT") or "TEXT" in name or "STRING" in name:
        return "str"
    return "numstr"

funcs = []
manifest = []
for opcode, source in sorted(targets):
    d = MANUAL.get(opcode) or defs.get(opcode) or {"args": [], "extensions": []}
    args = [a for a in d["args"] if a["type"] != "field_image"]
    exts = d["extensions"]
    is_hat = "shape_hat" in exts or ((pmvm.get(opcode) or {}).get("hat") and source == "vm")
    out = None
    for e in exts:
        if e.startswith("output_"): out = e[7:]
    is_statement = any(e.startswith("shape_") and e != "shape_hat" for e in exts)
    if not is_hat and out is None and not is_statement:
        # VM primitive with no shape info: if the primitive returns a value it is a reporter.
        # Heuristic from defs: control_if_return_else_return is a reporter; others default statement if they have substacks else reporter-union.
        if any(a["type"] == "input_statement" for a in args):
            is_statement = True
    fname = fname_for(opcode)
    params = []       # (ts_decl, kind, name)
    inputs = []
    fields = []
    handlers = []
    hi = 0
    for a in args:
        an = a["name"]; pn = camel(an.lower()) if an.isupper() else camel(an)
        if pn in [p[2] for p in params]: pn = pn + "2"
        if a["type"] == "input_statement":
            hi += 1
            hn = "handler" if hi == 1 else f"handler{hi}"
            params.append((f"{hn}: () => void", "handler", hn))
            handlers.append((an, hn))
        elif a["type"] == "input_value":
            ty = resolve_type(opcode, a)
            if ty == "bool":
                params.append((f"{pn}: Bool", "bool", pn)); inputs.append((an, f"fromBooleanSource({pn})"))
            elif ty == "num":
                params.append((f"{pn}: Num", "num", pn)); inputs.append((an, f"fromPrimitiveSource(InputType.Number, {pn}, 0)"))
            elif ty == "str":
                params.append((f"{pn}: Str", "str", pn)); inputs.append((an, f"fromPrimitiveSource(InputType.String, {pn}, '')"))
            else:
                params.append((f"{pn}: NumStr", "numstr", pn)); inputs.append((an, f"fromPrimitiveSource(InputType.String, {pn}, '')"))
        elif a["type"] == "field_variable":
            if an == "LIST":
                params.append((f"{pn}: ListReference", "list", pn)); fields.append((an, f"[{pn}.name, {pn}.id]"))
            else:
                params.append((f"{pn}: VariableReference", "var", pn)); fields.append((an, f"[{pn}.name, {pn}.id]"))
        elif a["type"].startswith("field_"):
            params.append((f"{pn}: string", "field", pn)); fields.append((an, f"[{pn}, null]"))
        else:
            params.append((f"{pn}: Str", "str", pn)); inputs.append((an, f"fromPrimitiveSource(InputType.String, {pn}, '')"))
    init_parts = []
    if inputs: init_parts.append("inputs: { " + ", ".join(f"{n}: {v}" for n, v in inputs) + " }")
    # handlers/substacks go into inputs too
    sub_inits = []
    for an, hn in handlers:
        var = f"sub{an.lower().capitalize()}"
        sub_inits.append(f"const {var} = substack({hn})")
        init_parts.append(f"inputs_{an}: {var}")
    if fields: init_parts.append("fields: { " + ", ".join(f"{n}: {v}" for n, v in fields) + " }")
    # merge inputs + substack inputs
    all_inputs = [f"{n}: {v}" for n, v in inputs]
    for an, hn in handlers:
        var = f"sub{an.lower().capitalize()}"
        all_inputs.append(f"...({var} ? {{ {an}: [Shadow.NoShadow, {var}] }} : {{}})")
    init = []
    if all_inputs: init.append("inputs: { " + ", ".join(all_inputs) + " }")
    if fields: init.append("fields: { " + ", ".join(f"{n}: {v}" for n, v in fields) + " }")
    body_lines = list(sub_inits)
    decl = ", ".join(p[0] for p in params)
    if is_hat:
        decl2 = (decl + ", " if decl else "") + "stack?: () => void"
        init2 = (", ".join(init) + ", " if init else "") + "topLevel: true"
        body_lines.append(f"const res = block('{opcode}', {{ {init2} }})")
        body_lines.append("attachStack(res.id, stack)")
        body_lines.append("return res")
        kind = "hat"
    elif is_statement or out is None and not handlers and False:
        body_lines.append(f"return block('{opcode}', {{ {', '.join(init)} }})")
        kind = "statement"
    elif out is not None or not is_statement:
        if out == "number": rt = "HikkakuNumber"
        elif out == "boolean": rt = "HikkakuBool"
        elif out == "string": rt = "HikkakuString"
        else: rt = "HikkakuNumber | HikkakuString"
        if is_statement:
            body_lines.append(f"return block('{opcode}', {{ {', '.join(init)} }})")
            kind = "statement"
        else:
            body_lines.append(f"return valueBlock<{rt}>('{opcode}', {{ {', '.join(init)} }})")
            kind = f"reporter<{rt}>"
    else:
        body_lines.append(f"return block('{opcode}', {{ {', '.join(init)} }})")
        kind = "statement"
    src = f"/** PenguinMod `{opcode}` ({source}). Generated by scripts/penguinmod-gen/gen_core.py - verify before editing. */\nexport const {fname} = ({decl if not is_hat else decl2}) => {{\n  " + "\n  ".join(body_lines) + "\n}"
    funcs.append(src)
    manifest.append({"opcode": opcode, "name": fname, "source": source, "kind": kind,
                     "args": [{"type": a["type"], "name": a["name"]} for a in args]})

header = """import { InputType, Shadow } from 'sb3-types/enum'
import { fromBooleanSource, fromPrimitiveSource } from '../core/block-helper'
import { attachStack, block, substack, valueBlock } from '../core/composer'
import type {
  HikkakuBool,
  HikkakuNumber,
  HikkakuString,
  ListReference,
  PrimitiveSource,
  VariableReference,
} from '../core/types'

// GENERATED FILE - do not edit by hand.
// Source: PenguinMod/PenguinMod-Vm (src/blocks) and PenguinMod/PenguinMod-Blocks
// (blocks_vertical), generated by scripts/penguinmod-gen/gen_core.py.
// Covers every PenguinMod-specific core opcode that hikkaku did not already
// provide. Menu/helper shadow blocks (names ending in _menu, argument_*,
// extension_*, expandable mutator helpers) are editor-internal and are not
// generated; see PENGUINMOD_BLOCKS.md for the full inventory.

type Num = PrimitiveSource<HikkakuNumber>
type Str = PrimitiveSource<HikkakuString>
type NumStr = PrimitiveSource<HikkakuNumber | HikkakuString>
type Bool = PrimitiveSource<HikkakuBool>

"""
out_path = f"{REPO}/packages/hikkaku/src/blocks/penguinmod-core.ts"
open(out_path, "w").write(header + "\n\n".join(funcs) + "\n")
json.dump(manifest, open(f"{REPO}/packages/hikkaku/src/blocks/penguinmod-core.manifest.json", "w"), indent=1)
print("generated", len(funcs), "functions ->", out_path)
print("names sample:", [m["name"] for m in manifest[:8]])
