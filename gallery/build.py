"""Assemble the public read-only gallery; no editor, audit, or private data."""
from pathlib import Path
import argparse
import hashlib
import shutil

ROOT=Path(__file__).resolve().parent.parent
REVISION="aa460a03fa650ec81dacc50bbbd12505145eefaa"
ARTIFACTS={
    "sdk/architecture/renderer/graphics.js":("gallery/vendor/architecture/graphics.js","63a466b0f973db3c40bab50f641d40cf91a5c65e75b9c85bca1ae56a416f64e7"),
    "sdk/architecture/renderer/native-architecture.cjs":("gallery/vendor/architecture/native-architecture.js","a6886364c4a53cf2530dcb144a6b2ca24e1f5e0aecdf2ede3cd81878c0851257"),
    "sdk/architecture/renderer/native-landscape.cjs":("gallery/vendor/architecture/native-landscape.js","5f97a5fd36ab662bea3db2f2fd056ea61d4cd443a2e66be898b4a70d5856985e"),
    "sdk/architecture/renderer/native-fantasy.cjs":("gallery/vendor/architecture/native-fantasy.js","834eac864c4cf6da940d2414f9fe1179e1e9df93224bb6028fa7cdfc9000a70d"),
    "sdk/architecture/renderer/native-surfaces.cjs":("gallery/vendor/architecture/native-surfaces.js","88096063525ac0a5197df8b1a1b43c6e90ae352219087ef49b5edb5d1d1a4eac"),
    "sdk/architecture/renderer/native-railings.cjs":("gallery/vendor/architecture/native-railings.js","cb74d33d8e60adb44a4a378df2de6c83171ffeaf2cdf482584a22bda5aa480c1"),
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
    for name in ("models","houses","components"):
        shutil.copytree(ROOT/name,output/name,ignore=shutil.ignore_patterns("*.py","*.js","*.html","*.sh","*.env*","checks","__pycache__"))
    site=output/"gallery";site.mkdir()
    for name in ("index.html","styles.css","app.js","furniture3d.js","house3d.js","lot-scene.js","components.html","components.js","components.css","architecture-THREE-LICENSE.txt","architecture-renderer.md"):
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
