import json, subprocess, os, time
OUT = os.path.expanduser("~/workspace/pm-src/files")

def gh(owner, repo, path, tries=3):
    for i in range(tries):
        r = subprocess.run(["/opt/hatch/bin/github", "call-read-tool", "--name", "get_file_contents",
                            "--arguments-json", json.dumps({"owner": owner, "repo": repo, "path": path})],
                           capture_output=True, text=True)
        try:
            d = json.loads(r.stdout)
            contents = d["result"]["content"]
        except Exception:
            contents = []
        for c in contents:
            res = c.get("resource") or {}
            if "text" in res:
                return res["text"]
        for c in contents:
            if c.get("type") == "text" and c.get("text", "").startswith("["):
                return c["text"]
        time.sleep(2 * (i + 1))
    return None

def save(rel, text):
    if text is None:
        print("MISS", rel, flush=True); return False
    p = os.path.join(OUT, rel)
    os.makedirs(os.path.dirname(p), exist_ok=True)
    open(p, "w").write(text)
    print("OK", rel, len(text), flush=True); return True

def exists(rel):
    return os.path.exists(os.path.join(OUT, rel))

d = json.load(open(os.path.expanduser("~/workspace/pm-src/ext-list.json")))
folders = [x["name"] for x in json.loads(d["result"]["content"][0]["text"])]
for folder in folders:
    rel_list = f"pmvm-ext/{folder}/_listing.json"
    if not exists(rel_list):
        listing = gh("PenguinMod", "PenguinMod-Vm", f"src/extensions/{folder}")
        if listing is None:
            print("MISS listing", folder, flush=True); continue
        try:
            items = json.loads(listing)
        except Exception:
            print("BAD listing", folder, flush=True); continue
        names = [x["name"] for x in items if x["type"] == "file"]
        save(rel_list, json.dumps(names))
    names = json.load(open(os.path.join(OUT, rel_list)))
    skip_words = (".min.js", "cannon", "three", "ammo", "oimo")
    cands = [n for n in names if n.endswith(".js") and not any(w in n for w in skip_words)]
    cands.sort(key=lambda n: (n != "index.js", n))
    for n in cands[:3]:
        rel = f"pmvm-ext/{folder}/{n}"
        if exists(rel): continue
        save(rel, gh("PenguinMod", "PenguinMod-Vm", f"src/extensions/{folder}/{n}"))
print("DONE", flush=True)
