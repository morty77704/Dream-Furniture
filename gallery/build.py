"""Assemble the public read-only gallery; no editor, audit, or private data."""
from pathlib import Path
import argparse
import hashlib
import shutil

ROOT=Path(__file__).resolve().parent.parent
REVISION="aa460a03fa650ec81dacc50bbbd12505145eefaa"
ARTIFACTS={
    "sdk/architecture/renderer/graphics.js":("gallery/vendor/architecture/graphics.js","9b0448cd268ae30a34df3caa0146d0755c4f35834958294078a26ae3252207b2"),
    "sdk/architecture/renderer/models.json":("gallery/vendor/architecture/models.json","2397b6e30dbf526c7dbea96434323a084e525bdaadde2077d8a4480345b6607b"),
    "sdk/furniture/three.min.js":("gallery/vendor/furniture/three.min.js","b193f3da4f7c4c6b6c168caaad6947d305675538372c9a6f46d638cee7b98430"),
}
def build(sdk, output):
    sdk, output = Path(sdk).resolve(), Path(output).resolve()
    if output == ROOT or output in ROOT.parents:
        raise ValueError("Output must be an isolated destination")
    if output.exists():
        raise ValueError("Output already exists; choose an empty new directory")
    output.mkdir(parents=True)
    for name in ("index.html","index.json"):
        shutil.copy2(ROOT/name,output/name)
    for name in ("models","houses"):
        shutil.copytree(ROOT/name,output/name,ignore=shutil.ignore_patterns("*.py","*.js","*.html","*.sh","*.env*","checks","__pycache__"))
    site=output/"gallery";site.mkdir()
    for name in ("index.html","styles.css","app.js","furniture3d.js","house3d.js","lot-scene.js","architecture-THREE-LICENSE.txt","architecture-renderer.md"):
        shutil.copy2(ROOT/"gallery"/name,site/name)
    dst=site/"vendor/furniture";dst.mkdir(parents=True)
    for name in ("THREE-LICENSE.txt","README.md"):
        shutil.copy2(ROOT/"gallery/vendor/furniture"/name,dst/name)
    for source,(relative,expected) in ARTIFACTS.items():
        src=sdk/source
        value=hashlib.sha256(src.read_bytes()).hexdigest()
        if expected and value!=expected:
            raise ValueError(f"Pinned renderer checksum mismatch: {source}")
        dest=output/relative;dest.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(src,dest)
    (output/".nojekyll").touch()
    print("Public gallery built:",output)
if __name__=="__main__":
    p=argparse.ArgumentParser();p.add_argument("--sdk",required=True);p.add_argument("--out",required=True)
    a=p.parse_args();build(a.sdk,a.out)
