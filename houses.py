"""Dream residences: local intake, immutable versions, public manifest. Python 3.10+."""
import argparse
from collections import Counter
import hashlib
from functools import lru_cache
import json
import os
from pathlib import Path
import re
import shutil
import sys
import tempfile

from house_render import (MODELS_SHA, REVISION, UPSTREAM, capture, compile_plan,
                          custom_ids, launch, sdk_root)

ROOT = Path(__file__).resolve().parent
FORMAT = "dream-houses/1"
META = "dream-residence/1"


def require(ok, reason):
    if not ok:
        raise ValueError(reason)


def encode(value):
    return (json.dumps(value, sort_keys=True, ensure_ascii=False, allow_nan=False,
                       separators=(",", ":")) + "\n").encode()


def digest(raw):
    return hashlib.sha256(raw).hexdigest()


def load(path, limit=48000000):
    require(not path.is_symlink() and 0 < path.stat().st_size <= limit, f"文件无效或过大 {path.name}")
    return json.loads(path.read_text("utf-8-sig"))


def label(s):
    require(isinstance(s, str) and s == s.strip() and 1 <= len(s) <= 64
            and not re.search(r"[\x00-\x1f<>|@\[\]\x60\\]", s), "请使用适合公开的短名称和作者署名")
    return s


def prefix(key, v):
    require(isinstance(key, str) and len(key) <= 56 and re.fullmatch("[a-z][a-z0-9]*(-[a-z0-9]+)*", key)
            and not re.fullmatch(r"(con|prn|aux|nul|com\d|lpt\d)", key), "住宅编号无效")
    require(type(v) is int and 1 <= v <= 999999, "版本无效")
    return f"houses/{key}/v{v}"


def read_catalog(sdk):
    raw = (sdk/"renderer/models.json").read_bytes()
    require(digest(raw) == MODELS_SHA, "基础模型版本不匹配，请使用说明中的公开组件")
    if (sdk/"catalog.json").is_file():
        catalog = load(sdk/"catalog.json")["furniture"]
    else:
        catalog = {}
        for p in (sdk.parents[1]/"catalog/furniture").glob("*.json"):
            catalog.update(load(p))
    models = json.loads(raw)
    require(models.keys() == catalog.keys(), "模型与内置图鉴不一致")
    return models, {k:v["name"] for k, v in catalog.items()}


def levels(d):
    return d.get("levels", [d])


def validate_fields(d):
    # Protect the public archive from unrelated envelopes or editor working files.
    fields = {
        "root": "version levels roof active room items rug supports finishes customFurniture lot",
        "levels": "version height following room items rug supports finishes links",
        "room": "doors windows width depth cutout points anchors rooms wallLines railings",
        "rooms": "width depth points anchors cutout", "cutout": "width depth",
        "doors": "kind a b open", "windows": "kind a b curtains",
        "finishes": "floors walls facade", "walls": "style a b", "floors": "room rect style",
        "facade": "base faces", "base": "id v band colors", "faces": "style a b",
        "style": "id v scale angle band skirt parts colors",
        "parts": "lowerFrame dado cornice lower skirting", "colors": "base cornice lower skirting trim",
        "links": "type turn style w d x z", "roof": "kind pitch axis color",
        "lot": "x z size ground patches objects items", "patches": "x z w d material shape",
        "objects": "kind x z w d h angle",
    }

    def walk(value, field):
        if field == "customFurniture":
            return  # checked separately against public model files
        if isinstance(value, dict):
            require(field in fields and value.keys() <= set(fields[field].split()), f"不支持的额外字段 {field}")
            for k, v in value.items():
                walk(v, k)
        elif isinstance(value, list):
            for v in value:
                walk(v, field)
        elif isinstance(value, str):
            require(len(value) <= 64 and not re.search(r"[\x00-\x1f<>:/\\@]", value), "住宅含不适合公开的字段")

    require(isinstance(d, dict) and type(d.get("version")) is int and d["version"] in (15,17,18,19,20,21),
            "需要 V0.34 编辑器导出的完整住宅")
    walk(d, "root")
    require((d["version"]==21)==("lot" in d),"庭院住宅需要 version 21 与 lot 字段")
    require(isinstance(levels(d), list) and 1 <= len(levels(d)) <= 32, "楼层数量异常")
    for l in levels(d):
        require(isinstance(l["items"], list) and len(l["items"]) <= 160 and l.get("room"), "楼层数据异常")
        for row in l["items"]:
            require(isinstance(row, list) and 7 <= len(row) <= 9 and type(row[0]) is int and
                    all(type(n) in (float, int) for n in row[1:7]), "家具引用无效")
    require(any(l["items"] for l in levels(d)) or d.get("lot",{}).get("items") or d.get("lot",{}).get("objects"), "空白方案不能作为成品收录")
    encode(d)


@lru_cache(maxsize=128)
def model_id(payload):
    return custom_ids([json.loads(payload)])[0]


def dependencies(root, house, names):
    counts = Counter(row[0] for level in levels(house) for row in level["items"])
    counts.update(row[0] for row in house.get("lot",{}).get("items",[]))
    custom = house.get("customFurniture", [])
    require(isinstance(custom, list) and len(custom) == sum(i >= 10000000 for i in counts), "自定义素材数量不符")
    resolved = {}
    if custom:
        ids = [model_id(encode(m)) for m in custom]
        require(set(ids) == {k for k in counts if k >= 10000000}, "自定义模型与引用不符")
        # JSON round trips through browsers can change 1.0 to 1. Compare parsed models,
        # then pin the hash of the published bytes, not the reformatted embedded bytes.
        wanted = {i:n for n,i in enumerate(ids)}
        for model in sorted((root/"models").glob("*/v*/design.json")):
            if not wanted:
                break
            raw = model.read_bytes()
            sha = digest(raw)
            candidate = json.loads(raw)
            ident = next((i for i,n in wanted.items() if custom[n] == candidate), None)
            if ident is None or model_id(encode(candidate)) != ident:
                continue
            meta = load(model.with_name("meta.json"))
            require(meta["sha256"] == sha and meta["model"] == model.relative_to(root).as_posix()
                    and meta["ref"] == "@"+model.parent.parent.name+"/"+model.parent.name,
                    "云端模型与版本信息不符")
            index = wanted.pop(ident)
            resolved[ident] = dict(source="catalog", ref=meta["ref"], name=meta["name"],
                                   embeddedIndex=index, sha256=sha, model=meta["model"])
        require(not wanted, "含未公开或版本不匹配的自定义家具，请先替换或完成正式入库")
    result = []
    for key, count in sorted(counts.items()):
        if key in resolved:
            entry = resolved[key]
        else:
            require(str(key) in names, f"未收录的内置家具 {key}")
            entry = dict(source="builtin", name=names[str(key)], ref=f"builtin:{key}")
        result.append(dict(entry, id=key, count=count))
    return result


def in_room(x, z, room):
    points = room.get("points")
    if not points:
        return True
    inside = False
    for (a,b),(c,d) in zip(points,points[1:]+points[:1]):
        if ((b > z) != (d > z)) and x < (c-a)*(z-b)/(d-b)+a:
            inside = not inside
    return inside


def floors(data, plan, base):
    result = []
    for i, level in enumerate(levels(data)):
        rooms = level["room"].get("rooms") or [level["room"]]
        labels = plan["levels"][i]["rooms"] if plan else None
        if labels:
            require(len(rooms) == len(labels), "设计稿与存档房间数不符")
        groups = []
        for j, room in enumerate(rooms):
            name = (labels[j].get("name") if labels else None) or f"空间 {j+1}"
            groups.append(dict(index=j, name=label(name), items=[]))
        for index, row in enumerate(level["items"]):
            hits = [j for j, r in enumerate(rooms) if in_room(row[1], row[2], r)]
            require(hits, f"{i+1}F 第 {index+1} 件家具中心不在任何房间内")
            groups[hits[0]]["items"].append(index)
        result.append(dict(floor=i+1, height=level.get("height", 2.85), rooms=groups,
                           preview=f"{base}/floor-{i+1}.webp"))
    return result


def metadata(root, names, key, version, title, author, files):
    base = prefix(key, version)
    house = json.loads(files["house.json"])
    validate_fields(house)
    plan = json.loads(files["plan.json"]) if "plan.json" in files else None
    deps = dependencies(root, house, names)
    info = floors(house, plan, base)
    roof = bool(house.get("roof"))
    paths = {"house.json", *(f'floor-{r["floor"]}.webp' for r in info)}
    if plan:
        paths.add("plan.json")
    if roof:
        paths.add("exterior.webp")
    require(paths == files.keys(), "预览缺失或有未列入清单的文件")
    for name, raw in files.items():
        if name.endswith(".webp"):
            require(raw.startswith(b"RIFF") and raw[8:12] == b"WEBP" and len(raw)>2700, "预览图无效")
    entry = dict(id=key, version=version, name=label(title), author=label(author),
                 kind="house" if roof else "interior", floors=len(info),
                 rooms=sum(len(f["rooms"]) for f in info), items=sum(r["count"] for r in deps),
                 cover=base+("/exterior.webp" if roof else "/floor-1.webp"),
                 house=base+"/house.json", meta=base+"/meta.json",
                 furniture=[r["ref"] for r in deps])
    if plan:
        entry["plan"] = base+"/plan.json"
    return dict(format=META, **entry, levels=info, dependencies=deps,
                files={n:digest(raw) for n,raw in files.items()},
                builtin=dict(revision=REVISION, models=UPSTREAM+"models.json", sha256=MODELS_SHA),
                editor="lot-beta" if house.get("lot") else "0.34", saveVersion=house["version"])


def summary(meta):
    return {k:v for k,v in meta.items() if k not in (
        "format","levels","dependencies","files","builtin","editor","saveVersion")}


def derived(rows):
    items = sorted(rows.values(), key=lambda e:(e["kind"],e["id"]))
    lines = ["# 筑梦工坊 · 住宅图鉴", "", "下载「存档」可在筑梦工坊 V0.34 打开。点预览查看该版本的全部文件。"]
    for kind, title in [("house", "成品住宅"), ("interior", "室内样板")]:
        group = [e for e in items if e["kind"]==kind]
        lines.extend(["", f"## {title} · {len(group)}", "",
                      "| 预览 | 作品 | 作者 | 楼层 | 空间 | 家具 | 下载 |",
                      "| --- | --- | --- | --- | --- | --- | --- |"])
        for e in group:
            base = prefix(e["id"],e["version"])[7:]
            cover = e["cover"][7:]
            plan = f' · [设计稿]({base}/plan.json)' if "plan" in e else ""
            lines.append(f'| [<img src="{cover}" width="210" alt="预览">]({base}) | {e["name"]} | '
                         f'{e["author"]} | {e["floors"]} | {e["rooms"]} | {e["items"]} | '
                         f'[存档]({base}/house.json){plan} |')
    return {"index.json":encode(dict(format=FORMAT,items=items)),
            "GALLERY.md":("\n".join(lines)+"\n").encode()}


def fingerprint(data):
    scene = json.loads(data)
    scene.pop("active", None)
    scene.pop("customFurniture", None)  # item IDs already encode the model content
    return digest(encode(scene))


def check(root, names):
    rows, seen = {}, set()
    directory = root/"houses"
    for path in sorted(directory.iterdir()) if directory.exists() else []:
        if path.name in ("index.json","GALLERY.md"):
            continue
        require(path.is_dir() and not path.is_symlink(), "住宅目录中存在未知文件")
        versions = list(path.iterdir())
        require(versions, "缺少版本目录")
        for v in range(1,len(versions)+1):
            folder = root/prefix(path.name, v)
            require(not folder.is_symlink() and all(f.is_file() and not f.is_symlink() for f in folder.iterdir()),
                    "版本目录含链接或子目录")
            m = load(folder/"meta.json")
            files = {p.name:p.read_bytes() for p in folder.iterdir() if p.name!="meta.json"}
            rebuilt = metadata(root,names,path.name,v,m["name"],m["author"],files)
            require(encode(m) == encode(rebuilt), f"{folder.name} 文件或元数据与入库版本不符")
            token = fingerprint(files["house.json"])
            require(token not in seen, "重复住宅")
            seen.add(token)
            rows[path.name] = summary(m)
    if rows or (directory/"index.json").exists():
        for name, raw in derived(rows).items():
            require((directory/name).read_bytes()==raw, name+" 与已收录的版本不一致")
    return rows, seen


def publish(root, names, key, title, author, previous, files):
    rows, seen = check(root,names)
    current = rows.get(key,{}).get("version",0)
    require(previous == current, f"当前版本为 {current}，改版需指定 --previous {current}")
    require(fingerprint(files["house.json"]) not in seen, "已有相同布置，请勿重复收录")
    version = current+1
    m = metadata(root,names,key,version,title,author,files)
    rows[key] = summary(m)
    directory = root/"houses"
    destination = root/prefix(key, version)
    require(not destination.exists(), "禁止覆盖已有版本")
    outputs = derived(rows)
    with tempfile.TemporaryDirectory(dir=root, prefix=".build-") as tmp:
        work = Path(tmp)
        stage = work/"version"
        stage.mkdir()
        for name, raw in {**files, "meta.json":encode(m)}.items():
            (stage/name).write_bytes(raw)
        for name, content in outputs.items():
            (work/name).write_bytes(content)
        old = {n:(directory/n).read_bytes() if (directory/n).exists() else None for n in outputs}
        destination.parent.mkdir(exist_ok=True,parents=True)
        stage.rename(destination)
        try:
            for name in outputs:
                os.replace(work/name,directory/name)
        except Exception:
            for name, raw in old.items():
                if raw is None:
                    (directory/name).unlink(missing_ok=True)
                else:
                    (directory/name).write_bytes(raw)
            shutil.rmtree(destination)
            if not current:
                destination.parent.rmdir()
            raise
    return dict(name=title,version=version,files=[prefix(key,version),"houses/index.json","houses/GALLERY.md"])


def add(args, sdk, models, names):
    require(args.public_ok, "仅在住宅、署名和预览获准公开后使用 --public-ok")
    prefix(args.id,args.previous+1)
    source = load(Path(args.source))
    plan = source if source.get("format") == "dream/1" else None
    if plan:
        if "name" in plan:
            label(plan["name"])
        result = compile_plan(sdk,plan)
        if result["warnings"]:
            print(json.dumps(result["warnings"],ensure_ascii=False),file=sys.stderr)
        house = result["house"]
    else:
        require(args.editor, "直接导入存档请用 --editor 指定本地 V0.34 HTML")
        house = source
    if house.get("lot") is not None:
        require(args.editor, "庭院住宅必须使用新版本编辑器实际回读验收")
    title = label(args.name or source.get("name",""))
    author = label(args.author)
    dependencies(ROOT,house,names)
    subset = {str(r[0]):models[str(r[0])] for l in levels(house) for r in l["items"] if r[0]<10000000}
    subset.update({str(r[0]):models[str(r[0])] for r in house.get("lot",{}).get("items",[]) if r[0]<10000000})
    from playwright.sync_api import sync_playwright
    with sync_playwright() as pw:
        browser = launch(pw,sdk)
        try:
            saved, views = capture(browser,sdk,house,subset,args.editor,args.angle)
        finally:
            browser.close()
    if plan:
        require(saved == house, "编辑器回读改变了设计稿，请按实际存档单独入库")
    files = dict(views)
    files["house.json"] = encode(saved)
    if plan:
        files["plan.json"] = encode(plan)
    return publish(ROOT,names,args.id,title,author,args.previous,files)


def main():
    parser = argparse.ArgumentParser(description="筑梦工坊 · 住宅入库")
    parser.add_argument("--sdk", default=os.environ.get("DREAM_WORKSHOP", ROOT.parent/"Dream-Workshop"))
    sub = parser.add_subparsers(dest="command",required=True)
    sub.add_parser("check")
    a = sub.add_parser("add")
    a.add_argument("id")
    a.add_argument("source")
    a.add_argument("--name")
    a.add_argument("--author",required=True)
    a.add_argument("--previous",type=int,default=0)
    a.add_argument("--public-ok",action="store_true")
    a.add_argument("--angle",type=int,default=45,help="外观相机角度，默认 45 度")
    a.add_argument("--editor",help="本机可信的筑梦工坊 V0.34 HTML 路径")
    args = parser.parse_args()
    sdk = sdk_root(args.sdk)
    models,names = read_catalog(sdk)
    if args.command=="check":
        rows,seen = check(ROOT,names)
        return dict(residences=len(rows),versions=len(seen))
    return add(args,sdk,models,names)


if __name__ == "__main__":
    try:
        print(json.dumps(main(),ensure_ascii=False,indent=2))
    except Exception as exc:
        sys.exit(f"未完成 · {exc}")
