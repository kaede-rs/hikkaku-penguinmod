import re, json, os, glob
SRC = os.path.expanduser("~/workspace/pm-src/files")
OUT = os.path.expanduser("~/workspace/pm-src")

def balanced(t, i, open_c, close_c):
    depth = 0; j = i
    instr = None; esc = False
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

# ---- blocks_vertical definitions (jsonInit) ----
defs = {}
for f in sorted(glob.glob(os.path.join(SRC, "pmblocks", "*.js"))):
    t = open(f).read()
    for m in re.finditer(r"Blockly\.Blocks\[['\"]([\w]+)['\"]\]", t):
        opcode = m.group(1)
        seg_start = m.end()
        seg = t[seg_start:seg_start+9000]
        jm = re.search(r"jsonInit\(\{", seg)
        args = []; extensions = []
        if jm:
            obj, _ = balanced(seg, jm.end()-1, '{', '}')
            for am in re.finditer(r'"args\d+":\s*\[', obj):
                arr, _ = balanced(obj, am.end()-1, '[', ']')
                for a in re.finditer(r'\{[^{}]*\}', arr):
                    o = a.group(0)
                    tm = re.search(r'"type":\s*"(\w+)"', o)
                    nm = re.search(r'"name":\s*"(\w+)"', o)
                    cm = re.search(r'"check":\s*\'?(\w+)\'?', o)
                    if tm and nm:
                        args.append({"type": tm.group(1), "name": nm.group(1), "check": cm.group(1) if cm else None})
            em = re.search(r'"extensions":\s*\[([^\]]*)\]', obj)
            if em: extensions = re.findall(r'"(\w+)"', em.group(1))
            om = re.search(r'"output":\s*"(\w+)"', obj)
            if om: extensions.append("output_" + om.group(1).lower())
        if opcode not in defs or args:
            defs[opcode] = {"args": args, "extensions": extensions, "file": os.path.basename(f)}
json.dump(defs, open(os.path.join(OUT, "blockdefs2.json"), "w"), indent=1)
print("defs2:", len(defs))

# ---- VM primitives + cast usage ----
def vm_info(folder):
    info = {}
    for f in sorted(glob.glob(os.path.join(SRC, folder, "*.js"))):
        t = open(f).read()
        prims = {}
        for sec in ["getPrimitives", "getHats"]:
            m = re.search(rf"{sec} \(\) \{{.*?return \{{(.*?)\}};", t, re.S)
            if m:
                for op, fn in re.findall(r"^\s*(\w+):\s*this\.(\w+)", m.group(1), re.M):
                    prims[op] = (fn, sec == "getHats")
        for op, (fn, is_hat) in prims.items():
            # function body
            casts = {}
            fm = re.search(rf"\n    {fn} \(args[^\{{]*\{{", t)
            if not fm: fm = re.search(rf"\n    {fn} \([^)]*\) \{{", t)
            if fm:
                body, _ = balanced(t, fm.end()-1, '{', '}')
                for cast, arg in re.findall(r"Cast\.(toNumber|toString|toBoolean|toListIndex)\(args\.(\w+)", body):
                    casts[arg] = cast
                all_args = sorted(set(re.findall(r"args\.(\w+)", body)))
            else:
                all_args = []
            info[op] = {"fn": fn, "hat": is_hat, "casts": casts, "args": all_args, "file": os.path.basename(f)}
    return info

pmvm = vm_info("pmvm-blocks")
json.dump(pmvm, open(os.path.join(OUT, "pmvm.json"), "w"), indent=1)
diff = json.load(open(os.path.join(OUT, "core-diff.json")))
missing = diff["missing"]
nodef = [o for o in missing if o not in defs]
print("missing core:", len(missing), "without blockdef:", len(nodef), nodef)
for o in missing:
    d = defs.get(o, {})
    v = pmvm.get(o, {})
    print(o, "| def args:", [(a["type"], a["name"], a["check"]) for a in d.get("args", [])], "| ext:", d.get("extensions"), "| vm args:", v.get("args"), "| casts:", v.get("casts"), "| hat:", v.get("hat"))
