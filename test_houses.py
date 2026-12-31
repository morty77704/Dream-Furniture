"""Local regression tests. Only temporary directories are written."""
import json
from pathlib import Path
import shutil
import sys
import tempfile
import unittest
import houses as h

sdk = h.sdk_root(sys.argv.pop(1) if len(sys.argv)>1 else h.ROOT.parent/"Dream-Workshop")
_, names = h.read_catalog(sdk)


def files(key):
    folder = h.ROOT/"houses"/key/"v1"
    return {f.name:f.read_bytes() for f in folder.iterdir() if f.name!="meta.json"}


class TestHouses(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.root = Path(folder.name)

    def put(self, key="demo", source="tea", prev=0):
        return h.publish(self.root,names,key,"样板","Test",prev,files(source))

    def test_full_catalog(self):
        latest, fingerprints = h.check(h.ROOT,names)
        self.assertGreaterEqual(len(fingerprints),len(latest))
        for entry in latest.values():
            m = h.load(h.ROOT/entry["meta"])
            house = h.load(h.ROOT/entry["house"])
            self.assertEqual(m["items"],sum(d["count"] for d in m["dependencies"]))
            for data, floor in zip(h.levels(house),m["levels"]):
                self.assertEqual(sorted(i for r in floor["rooms"] for i in r["items"]),
                                 list(range(len(data["items"]))))
            if entry.get("plan"):
                source=h.load(h.ROOT/entry["plan"])
                if entry["plan"].endswith("/source-plan.json"):
                    h.validate_source_plan(source,house,m["dependencies"],names)
                else:
                    compiled = h.compile_plan(sdk,source)["house"]
                    self.assertEqual(compiled,house)

    def test_immutable(self):
        self.put()
        original = self.root/"houses/demo/v1/house.json"
        saved = original.read_bytes()
        with self.assertRaises(ValueError):
            self.put("demo","rain")
        with self.assertRaises(ValueError):
            self.put("repeat")
        self.put("demo","rain",1)
        self.assertEqual(original.read_bytes(),saved)
        latest, versions = h.check(self.root,names)
        self.assertEqual(latest["demo"]["version"],2)
        self.assertEqual(len(versions),2)
        original.write_bytes(saved+b" ")
        self.assertRaises(ValueError,h.check,self.root,names)

    def test_custom(self):
        self.assertRaises(ValueError,self.put,"custom","cloud-tea")
        self.assertFalse((self.root/"houses").exists())
        shutil.copytree(h.ROOT/"models",self.root/"models")
        self.put("custom","cloud-tea")
        folder = self.root/"houses/custom/v1"
        meta = h.load(folder/"meta.json")
        self.assertIn("@studio-orchid/v1",meta["furniture"])
        self.assertEqual({d["ref"] for d in meta["dependencies"] if d["source"] == "catalog"},
                         {f"@studio-{s}/v1" for s in ("table","cabinet","chair","cat-tower","orchid","hydrangea")})
        self.assertEqual(h.load(folder/"house.json")["supports"],[[10,7],[11,7]])
        (self.root/"models/studio-orchid/v1/design.json").unlink()
        self.assertRaises(ValueError,h.check,self.root,names)

    def test_courtyard_source_matching(self):
        entry=h.ROOT/"houses/dot-bishui-xianju/v1"
        if not entry.is_dir(): self.skipTest("没有带源稿的庭院样本")
        plan=h.load(entry/"source-plan.json");house=h.load(entry/"house.json");meta=h.load(entry/"meta.json")
        h.validate_source_plan(plan,house,meta["dependencies"],names)
        self.assertTrue(any(p.get("angle") for p in house["lot"]["patches"]))
        self.assertEqual(len(house["levels"][0]["supports"]),3)
        plan["levels"][0]["rooms"][0]["rect"][0]+=1
        self.assertRaises(ValueError,h.validate_source_plan,plan,house,meta["dependencies"],names)
        plan=h.load(entry/"source-plan.json")
        plan["lot"]["patches"][11]["angle"]+=10
        self.assertRaises(ValueError,h.validate_source_plan,plan,house,meta["dependencies"],names)

    def test_rejections(self):
        self.assertRaises(ValueError,self.put,"../outside")
        sample = files("tea")
        missing = dict(sample)
        del missing["floor-1.webp"]
        self.assertRaises(ValueError,h.publish,self.root,names,"demo","样板","Test",0,missing)
        data = json.loads(sample["house.json"])
        data["privateNotes"] = "private"
        self.assertRaises(ValueError,h.validate_fields,data)
        del data["privateNotes"]
        data["levels"][0]["items"][0][0] = 99999
        self.assertRaises(ValueError,h.dependencies,self.root,data,names)
        self.assertFalse((self.root/"houses").exists())


if __name__ == "__main__":
    unittest.main()
