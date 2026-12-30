"""Publish versioned Dream Workshop furniture. Python 3.10+ and the public SDK."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import sys
import tempfile
import shutil

ROOT = Path(__file__).resolve().parent
FORMAT = "dream-catalog/1"
LIMIT = 4_000_000


def require(ok, reason):
    if not ok:
        raise ValueError(reason)


def encode(data):
    return (json.dumps(data, ensure_ascii=False, allow_nan=False, sort_keys=True,
                       separators=(",", ":")) + "\n").encode()


def digest(data):
    return hashlib.sha256(data).hexdigest()


def label(text):
    require(isinstance(text, str) and 0 < len(text.strip()) <= len(text) <= 64
            and not re.search(r"[\x00-\x1f<>|\[\]\x60@\\]", text), "名称、分类或署名不适合公开")
    return text.strip()


def slug(value):
    require(re.fullmatch(r"[a-z][a-z0-9]*(?:-[a-z0-9]+)+", value) and len(value) <= 64,
            "编号使用小写作者前缀和短横线，如 dot-cloud-lamp")
    return value


def prefix(key, version):
    require(type(version) is int and 1 <= version <= 999999, "版本无效")
    return f"models/{slug(key)}/v{version}"


def sdk(folder):
    path = Path(folder).resolve()
    if (path / "sdk/commissions/commission.py").is_file():
        path = path / "sdk/commissions"
    require((path / "commission.py").is_file(), "请用 --sdk 指定已解压的 V0.34.1 委托包或 Dream-Workshop 目录")
    sys.path.insert(0, str(path))
    import commission
    return commission


def model_info(c, path):
    require(not path.is_symlink() and 0 < path.stat().st_size <= LIMIT, "模型文件必须在 4 MB 以内")
    obj = c.Furniture.load(path)
    info = obj.inspect()
    require(info["ok"], str(info["errors"]))
    raw = encode(obj.data)
    require(len(raw) <= LIMIT, "规范化文件过大")
    return obj, raw, info


def metadata(key, version, author, obj, raw, info, image):
    base = prefix(key, version)
    require(image.startswith(b"\x89PNG\r\n\x1a\n") and len(image) <= 500000, "预览图无效")
    return dict(id=key, version=version, author=label(author), name=label(obj.data["name"]),
                category=label(obj.data["category"]), ref=f"@{key}/v{version}",
                size_m=info["size"], front=obj.data["front"], palettes=sorted(obj.data["palettes"]),
                model=base+"/design.json", preview=base+"/preview.png", bytes=len(raw),
                sha256=digest(raw), preview_sha256=digest(image))


def derived(rows):
    items = [rows[k] for k in sorted(rows)]
    index = encode(dict(format=FORMAT, items=items))
    require(len(items) <= 10000 and len(index) <= 10_000_000, "请先拆分图鉴")
    gallery = ["# 筑梦工坊 · 家具图鉴", "", f"共 {len(items)} 款。尺寸为估算宽 × 高 × 深，单位为米。", "",
               "| 预览 | 作品 | 类别 | 设计师 | 尺寸 | 建房引用 |", "| --- | --- | --- | --- | --- | --- |"]
    for r in items:
        dim = " × ".join(str(x) for x in r["size_m"])
        gallery.append(f'| ![预览]({r["preview"]}) | [{r["name"]}]({r["model"]}) | '
                       f'{r["category"]} | {r["author"]} | {dim} | {chr(96)}{r["ref"]}{chr(96)} |')
    return {"index.json": index, "GALLERY.md": ("\n".join(gallery)+"\n").encode()}


def validate(root, c):
    rows, seen = {}, set()
    for path in sorted((root/"models").glob("*")):
        key = slug(path.name)
        versions = list(path.iterdir())
        require(versions and not path.is_symlink(), "空目录或链接")
        for v in range(1, len(versions)+1):
            folder = root/prefix(key, v)
            require(not folder.is_symlink() and {p.name for p in folder.iterdir()} ==
                    {"meta.json", "design.json", "preview.png"}, f"{folder} 文件或版本不完整")
            require(not any(p.is_symlink() for p in folder.iterdir()), "不支持链接")
            obj, raw, info = model_info(c, folder/"design.json")
            meta = (folder/"meta.json").read_bytes()
            author = json.loads(meta)["author"]
            row = metadata(key, v, author, obj, raw, info, (folder/"preview.png").read_bytes())
            require(raw == (folder/"design.json").read_bytes() and encode(row) == meta, f"{key} v{v} 文件不一致")
            require(row["sha256"] not in seen, "重复作品")
            seen.add(row["sha256"])
            rows[key] = row
    if rows or (root/"index.json").exists():
        for name, expected in derived(rows).items():
            require((root/name).read_bytes() == expected, f"{name} 与素材不一致，请检查合并结果")
    return rows, seen


def approved_source(c, work, raw):
    """Match the canonical model to the last approved audit round, entirely locally."""
    require(work, "独立作品需 --audit 指向审核工作目录（包含 r0），先完成 audit.py decide")
    folder = Path(work)
    require(folder.is_dir() and (folder/"r0").is_dir(), "请指定含 r0 的审核根目录，不能只交 verdict.json")
    audit = c.audit_module()
    status, latest, req, verdict = audit.current(folder)
    if status == "new" and req:
        raise ValueError("上一轮已退回，请修改并重新送审")
    require(status == "approved" and verdict and verdict.get("decision") == "pass",
            f"尚无正式通过回执，审核状态为 {status}")
    rounds = {p.name for p in folder.iterdir() if re.fullmatch(r"r[0-9]+", p.name)}
    require(rounds == {f"r{i}" for i in range(req["round"]+1)} and latest == folder/f'r{req["round"]}',
            "审核轮次不完整或存在其他版本，请核对最新一轮")
    require(req.get("views") == list(audit.VIEWS) and isinstance(req.get("questions"), dict),
            "审核请求缺少完整的五面检查信息")
    require(digest(raw) == req["files"]["design.json"], "当前作品与审核通过的版本不同，请重新送审")
    return dict(mode=audit.mode_of(req), round=req["round"])


def add(root, c, args):
    require(args.public_ok, "仅在已获准公开作品和署名后使用 --public-ok")
    key = slug(args.id)
    rows, seen = validate(root, c)
    current = rows.get(key, {}).get("version", 0)
    require(current == args.previous, f"当前为 v{current}。更新请显式给出 --previous {current}")
    version = current + 1
    path = Path(args.source)
    if path.is_dir():
        require(not args.audit, "委托交付目录请使用 --order，独立作品文件才使用 --audit")
        require(args.order is not None, "委托交付目录需要 --order 和原委托单")
        order = c.checked(c.read_json(args.order))
        c.receive(order, path)
        path = path / "design.json"
    else:
        require(args.order is None, "委托作品请提供完整交付目录")
    obj, raw, info = model_info(c, path)
    if args.order is None:
        approved_source(c, args.audit, raw)
    require(digest(raw) not in seen, "这份模型已经收录，无需重复提交")
    author = label(args.author)
    from furniture import snapshots
    with tempfile.TemporaryDirectory(dir=root, prefix=".build-") as tmp:
        work = Path(tmp)
        stage = work/"version"
        snapshots([obj], stage, [("preview", 0, 32, 22, "原色")], 320, 320)
        row = metadata(key, version, author, obj, raw, info, (stage/"preview.png").read_bytes())
        (stage/"meta.json").write_bytes(encode(row))
        (stage/"design.json").write_bytes(raw)
        rows[key] = row
        outputs = derived(rows)
        for name, content in outputs.items():
            (work/name).write_bytes(content)
        target = root/prefix(key, version)
        require(not target.exists(), "该版本已存在")
        target.parent.mkdir(parents=True, exist_ok=True)
        old = {name: (root/name).read_bytes() if (root/name).exists() else None for name in outputs}
        stage.rename(target)
        try:
            for name in outputs:
                os.replace(work/name, root/name)
        except Exception:
            for name, data in old.items():
                if data is None:
                    (root/name).unlink(missing_ok=True)
                else:
                    (root/name).write_bytes(data)
            shutil.rmtree(target)
            raise
    return dict(ref=row["ref"], files=[prefix(key, version), *outputs], warnings=info["warnings"])


def main():
    p = argparse.ArgumentParser(description="筑梦工坊 · 家具入库")
    p.add_argument("--sdk", default=os.environ.get("DREAM_SDK", ROOT.parent/"Dream-Workshop"))
    sub = p.add_subparsers(dest="action", required=True)
    sub.add_parser("check")
    search = sub.add_parser("search")
    search.add_argument("keyword", nargs="?", default="")
    a = sub.add_parser("add")
    a.add_argument("id")
    a.add_argument("source", help="已验收的交付目录，或获准公开的独立作品 JSON")
    evidence = a.add_mutually_exclusive_group(required=True)
    evidence.add_argument("--order", help="委托作品的原委托单")
    evidence.add_argument("--audit", help="独立作品的审核工作目录，包含 r0 等轮次")
    a.add_argument("--author", required=True)
    a.add_argument("--previous", type=int, default=0)
    a.add_argument("--public-ok", action="store_true")
    args = p.parse_args()
    if args.action == "search":
        items = json.loads((ROOT/"index.json").read_bytes())["items"]
        return [r for r in items if args.keyword.casefold() in
                " ".join(r[k] for k in ("ref", "name", "category", "author")).casefold()]
    c = sdk(args.sdk)
    if args.action == "check":
        rows, seen = validate(ROOT, c)
        return dict(items=len(rows), versions=len(seen))
    return add(ROOT, c, args)


if __name__ == "__main__":
    try:
        print(json.dumps(main(), ensure_ascii=False, allow_nan=False, indent=2))
    except (OSError, ValueError, KeyError, TypeError, AttributeError, RuntimeError, ImportError) as exc:
        sys.exit(f"未完成 · {exc}")
