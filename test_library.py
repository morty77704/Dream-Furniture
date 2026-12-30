"""Run with python -B test_library.py PATH_TO_COMMISSION_KIT."""
import json
from pathlib import Path
import sys
import tempfile
from types import SimpleNamespace
import unittest
from unittest.mock import patch
import library as lib

# All reviewer responses in these tests are synthetic protocol fixtures.

c = lib.sdk(sys.argv.pop(1) if len(sys.argv) > 1 else lib.ROOT.parent/"Dream-Workshop")
source = lib.ROOT/"models/studio-table/v1"


class LibraryTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        self.args = SimpleNamespace(id="test-table", source=source/"design.json", author="Test",
                                    previous=0, public_ok=True, order=None, audit=None)
        def preview(objects, stage, *args):
            stage.mkdir()
            (stage/"preview.png").write_bytes((source/"preview.png").read_bytes())
        renderer = patch("furniture.snapshots", preview)
        renderer.start()
        self.addCleanup(renderer.stop)

    def put(self):
        return lib.add(self.root, c, self.args)

    def review(self, mode="cross", decision="pass"):
        audit = c.audit_module()
        work = self.root/"checks"
        self.args.audit = work

        def render(objects, stage, *, png, contacts):
            (stage/"review.png").write_bytes((source/"preview.png").read_bytes())
            contacts.update(size=[1.2, .6, .67], groups=[dict(ids=[0], min=[0, 0, 0])])

        with patch("audit.review", render):
            audit.prepare(self.args.source, work, "PrivateBrief", mode=mode)
        _, stage, req, _ = audit.current(work)
        if decision:
            result = dict(ticket=req["ticket"], mode=mode, independent=mode=="independent",
                          decision=decision, summary="fixture", fixes=[],
                          views={v:"fixture "+v for v in audit.VIEWS},
                          answers={k:"fixture" for k in req["questions"]},
                          challenge=dict(view="侧面", part="脚", concern="位置", evidence="fixture"))
            if decision == "revise":
                result["fixes"] = [dict(view="侧面", part="脚", problem="fixture", change="fixture")]
            audit.decide(work, result)
        return stage

    def changed(self):
        data = json.loads(self.args.source.read_bytes())
        data["name"] = "Updated"
        self.args.source = self.root/"new.json"
        self.args.source.write_bytes(lib.encode(data))

    def test_requires_review(self):
        self.assertRaisesRegex(ValueError, "audit", self.put)
        self.review(decision=None)
        self.assertRaisesRegex(ValueError, "pending", self.put)
        self.assertFalse((self.root/"models").exists())

    def test_revision_chain(self):
        self.review(decision="revise")
        self.assertRaises(ValueError, self.put)
        self.changed()
        stage = self.review()
        self.assertEqual(stage.name, "r1")
        self.assertEqual(self.put()["ref"], "@test-table/v1")
        self.assertNotIn(b"PrivateBrief", (self.root/"index.json").read_bytes())

    def test_unverified(self):
        self.review(decision="unverified")
        self.assertRaises(ValueError, self.put)

    def test_tamper(self):
        stage = self.review()
        for name in ("review.png", "design.json", "request.json", "verdict.json"):
            path = stage/name
            raw = path.read_bytes()
            path.write_bytes(b"{}")
            with self.assertRaises((ValueError, KeyError)):
                self.put()
            path.write_bytes(raw)
        (stage.parent/"r1").mkdir()
        self.assertRaisesRegex(ValueError, "轮次", self.put)
        (stage.parent/"r1").rmdir()
        self.changed()
        self.assertRaisesRegex(ValueError, "版本不同", self.put)
        self.assertFalse((self.root/"index.json").exists())

    def test_upgrade(self):
        self.review(mode="independent")
        self.assertEqual(self.put()["ref"], "@test-table/v1")
        self.assertRaises(ValueError, self.put)
        self.args.previous = 1
        self.assertRaises(ValueError, self.put)
        self.changed()
        self.assertRaisesRegex(ValueError, "版本不同", self.put)
        self.args.audit.rename(self.root/"old")
        self.review()
        self.assertEqual(self.put()["ref"], "@test-table/v2")
        self.assertEqual(len(lib.validate(self.root, c)[1]), 2)
        self.assertEqual((self.root/"models/test-table/v1/design.json").read_bytes(),
                         (source/"design.json").read_bytes())
        (self.root/"models/test-table/v1/design.json").write_bytes(self.args.source.read_bytes())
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
