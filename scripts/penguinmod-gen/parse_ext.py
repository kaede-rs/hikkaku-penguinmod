import re, json, os, glob
SRC = os.path.expanduser("~/workspace/pm-src/files/pmvm-ext")
OUT = os.path.expanduser("~/workspace/pm-src")

def balanced(t, i, open_c, close_c):
    depth = 0; j = i; instr = None; esc = False
    while j < len(t):
        c = t[j]
        if instr:
            if esc: esc = False
            elif c == '\\': esc = True
            elif c == instr: instr = None
        else:
            if c in '"\'`': instr = c
            elif c == open_c: depth += 1
            elif c == close_c:
                depth -= 1
                if depth == 0: return t[i:j+1], j+1
        j += 1
    return t[i:], len(t)

def split_top(arr_text):
    # split array contents into top-level object chunks
    chunks = []
    i = 0
    while i < len(arr_text):
        if arr_text[i] == '{':
            obj, j = balanced(arr_text, i, '{', '}')
            chunks.append(obj); i = j
        else:
            i += 1
    return chunks


def helper_blocks(t):
    """Blocks built via createCommandBlock('op', 'text', {ARGS}) style helpers (jg_3d/info.js)."""
    out = []
    for m in re.finditer(r"create(Command|Reporter|Boolean|Conditional|Loop|Hat)Block\(\s*['\"]([\w]+)['\"]", t):
        kind = m.group(1).upper()
        seg = t[m.end():m.end()+2500]
        args = []
        bm = re.search(r"\{", seg)
        if bm:
            obj, _ = balanced(seg, bm.start(), '{', '}')
            # only treat as arguments if it looks like an args map (infoArgument / type:)
            if "infoArgument" in obj or "type:" in obj:
                for km in re.finditer(r"(\w+):\s*(?:infoArgument\(([^)]*)\)|infoArgumentMenu\(\s*(?:Scratch\.)?ArgumentType\.(\w+)|\{[^}]*?type:\s*(?:Scratch\.)?ArgumentType\.(\w+))", obj):
                    ty = km.group(3) or km.group(4)
                    if not ty and km.group(2) is not None:
                        v = km.group(2).strip()
                        if re.fullmatch(r"-?[\d.]+", v): ty = "NUMBER"
                        elif v in ("true", "false"): ty = "BOOLEAN"
                        elif v.startswith("'COLOR'") or v.startswith('"COLOR"'): ty = "COLOR"
                        elif v.startswith("'ANGLE'") or v.startswith('"ANGLE"'): ty = "ANGLE"
                        else: ty = "STRING"
                    args.append({"name": km.group(1), "type": ty, "menu": None, "default": None})
        out.append({"opcode": m.group(2), "blockType": {"COMMAND":"COMMAND","REPORTER":"REPORTER","BOOLEAN":"BOOLEAN","CONDITIONAL":"CONDITIONAL","LOOP":"LOOP","HAT":"HAT"}[kind], "args": args, "branchCount": 1 if kind in ("Conditional","Loop") else 0})
    return out

def module_id(t):
    m = re.search(r"module\.exports\s*=\s*\{[^}]*?id:\s*['\"]([\w-]+)['\"]", t, re.S)
    return m.group(1) if m else None


def parse_menus(seg):
    """Extract static menu item values from a getInfo segment's `menus: {...}`."""
    mm = re.search(r"menus:\s*\{", seg)
    if not mm:
        return {}
    mobj, _ = balanced(seg, mm.end()-1, '{', '}')
    menus = {}
    for km in re.finditer(r"(\w+):\s*", mobj):
        if km.group(1) in ("items", "acceptReporters"):
            continue  # nested keys of the object form, not menu names
        rest = mobj[km.end():]
        if rest.startswith('['):
            arr, _ = balanced(mobj, km.end(), '[', ']')
        elif rest.startswith('{'):
            obj, _ = balanced(mobj, km.end(), '{', '}')
            im = re.search(r"items:\s*\[", obj)
            if not im:
                menus[km.group(1)] = []
                continue
            arr, _ = balanced(obj, im.end()-1, '[', ']')
        else:
            continue
        values = [a or b for a, b in re.findall(r"value:\s*'([^']*)'|value:\s*\"([^\"]*)\"", arr)]
        if not values:
            values = [a or b for a, b in re.findall(r"'([^']*)'|\"([^\"]*)\"", arr)]
        menus[km.group(1)] = values
    return menus

result = {}
for folder in sorted(os.listdir(SRC)):
    d = os.path.join(SRC, folder)
    if not os.path.isdir(d): continue
    files = [f for f in sorted(os.listdir(d)) if f.endswith('.js')]
    files.sort(key=lambda n: (n != 'index.js', n))
    ext = None
    for fn in files:
        t = open(os.path.join(d, fn), errors="ignore").read()
        # find getInfo blocks
        for gm in re.finditer(r"getInfo\s*\(\s*\)\s*\{", t):
            seg, _ = balanced(t, gm.end()-1, '{', '}')
            idm = re.search(r"\bid:\s*['\"]([\w-]+)['\"]", seg)
            bm = re.search(r"blocks:\s*\[", seg)
            if not bm: continue
            arr, _ = balanced(seg, bm.end()-1, '[', ']')
            blocks = []
            for chunk in split_top(arr):
                om = re.search(r"opcode:\s*['\"]([\w]+)['\"]", chunk)
                if not om: continue
                btm = re.search(r"blockType:\s*(?:Scratch\.)?(?:BlockType\.)?['\"]?(\w+)", chunk)
                args = []
                am = re.search(r"arguments:\s*\{", chunk)
                if am:
                    aobj, _ = balanced(chunk, am.end()-1, '{', '}')
                    for km in re.finditer(r"(\w+):\s*\{", aobj):
                        kseg = aobj[km.start():km.start()+300]
                        tm = re.search(r"type:\s*(?:Scratch\.)?ArgumentType\.(\w+)", kseg)
                        mm = re.search(r"menu:\s*['\"]([\w]+)['\"]", kseg)
                        dm = re.search(r"defaultValue:\s*(?:'([^']*)'|\"([^\"]*)\"|(-?[\d.]+|true|false))", kseg)
                        default = next((g for g in dm.groups() if g is not None), None) if dm else None
                        args.append({"name": km.group(1), "type": tm.group(1) if tm else None, "menu": mm.group(1) if mm else None, "default": default})
                bc = re.search(r"branchCount:\s*(\d+)", chunk)
                blocks.append({"opcode": om.group(1), "blockType": btm.group(1) if btm else None,
                               "args": args, "branchCount": int(bc.group(1)) if bc else 0})
            if blocks:
                eid = idm.group(1) if idm else folder
                menus = parse_menus(seg)
                if eid not in result:
                    result[eid] = {"folder": folder, "file": fn, "blocks": blocks, "menus": menus}
                else:
                    have = {b["opcode"] for b in result[eid]["blocks"]}
                    result[eid]["blocks"] += [b for b in blocks if b["opcode"] not in have]
                    result[eid].setdefault("menus", {}).update(menus)
    for fn in files:
        t = open(os.path.join(d, fn), errors="ignore").read()
        hb = helper_blocks(t)
        if hb:
            eid = module_id(t) or folder
            if eid not in result:
                result[eid] = {"folder": folder, "file": fn, "blocks": hb}
            else:
                have = {b["opcode"] for b in result[eid]["blocks"]}
                result[eid]["blocks"] += [b for b in hb if b["opcode"] not in have]
json.dump(result, open(f"{OUT}/extensions.json", "w"), indent=1)
total = sum(len(v["blocks"]) for v in result.values())
print("extensions parsed:", len(result), "blocks:", total)
for eid, v in result.items():
    print(eid, f"({v['folder']}/{v['file']})", len(v["blocks"]))
empty = [f for f in sorted(os.listdir(SRC)) if os.path.isdir(os.path.join(SRC, f))]
print("folders present:", len(empty))
