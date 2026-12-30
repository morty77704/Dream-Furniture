"""Run with python -B test_library.py PATH_TO_COMMISSION_KIT."""
import json
from pathlib import Path
import sys
import tempfile
from types import SimpleNamespace
import unittest
from unittest.mock import patch
import library as lib

c = lib.sdk(sys.argv.pop(1) if len(sys.argv) > 1 else lib.ROOT.parent/"Dream-Workshop")
source = lib.ROOT/"models/studio-table/v1"


class LibraryTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        self.args = SimpleNamespace(id="test-table", source=source/"design.json", author="Test",
                                    previous=0, public_ok=True, order=None)
        def preview(objects, stage, *args):
            stage.mkdir()
            (stage/"preview.png").write_bytes((source/"preview.png").read_bytes())
        renderer = patch("furniture.snapshots", preview)
        renderer.start()
        self.addCleanup(renderer.stop)

    def put(self):
        return lib.add(self.root, c, self.args)

    def test_upgrade(self):
        self.assertEqual(self.put()["ref"], "@test-table/v1")
        self.assertRaises(ValueError, self.put)
        self.args.previous = 1
        self.assertRaises(ValueError, self.put)
        data = json.loads(self.args.source.read_bytes())
        data["name"] = "Updated"
        self.args.source = self.root/"new.json"
        self.args.source.write_bytes(lib.encode(data))
        self.assertEqual(self.put()["ref"], "@test-table/v2")
        self.assertEqual(len(lib.validate(self.root, c)[1]), 2)
        self.assertEqual((self.root/"models/test-table/v1/design.json").read_bytes(),
                         (source/"design.json").read_bytes())
        (self.root/"models/test-table/v1/design.json").write_bytes(lib.encode(data))
        self.assertRaises(ValueError, lib.validate, self.root, c)

    def test_guard(self):
        self.args.public_ok = False
        self.assertRaises(ValueError, self.put)
        self.args.public_ok = True
        self.args.id = "../outside"
        self.assertRaises(ValueError, self.put)
        self.args.id = "test-table"
        self.args.source = self.root/"broken.json"
        self.args.source.write_bytes(b"{}")
        self.assertRaises(ValueError, self.put)
        self.assertFalse((self.root/"index.json").exists())

    def test_delivery(self):
        order = c.request("table", "PrivateName", "PrivateBrief", [None]*3)
        self.args.order = self.root/"order.json"
        self.args.order.write_bytes(c.encoded(order))
        self.args.source = self.root
        self.assertRaises(ValueError, self.put)
        files = {"design.json": (source/"design.json").read_bytes(), "review.png": b"fixture"}
        for name, raw in files.items():
            (self.root/name).write_bytes(raw)
        receipt = dict(format=c.DELIVERY, id=order["id"], designer=order["designer"],
                       order_sha256=c.digest(c.encoded(order)), size_cm=[120, 60, 67],
                       name=json.loads(files["design.json"])["name"], mode="cross",
                       files={name: c.digest(raw) for name, raw in files.items()})
        (self.root/"receipt.json").write_bytes(c.encoded(receipt))
        (self.root/"review.png").write_bytes(b"changed")
        self.assertRaises(ValueError, self.put)
        (self.root/"review.png").write_bytes(files["review.png"])
        for path in self.put()["files"]:
            target = self.root/path
            for f in target.iterdir() if target.is_dir() else [target]:
                self.assertNotIn(b"Private", f.read_bytes())
                self.assertNotIn(order["id"].encode(), f.read_bytes())


if __name__ == "__main__":
    unittest.main()
