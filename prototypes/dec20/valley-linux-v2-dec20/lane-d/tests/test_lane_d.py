import sys, pathlib, tempfile, unittest
sys.path.insert(0,str(pathlib.Path(__file__).resolve().parents[1]/"src"))
from valley_persist.manifest import sign, verify_manifest, check_update, sha256_hex
from valley_persist.slots import ABSlots, SlotError
from valley_persist.converter import Disk, evaluate_target
from valley_persist.luks_plan import luks_plan
from valley_persist.hardening import audit, BASELINE

KEY=b"test-key-not-production"
def manifest(version=(2,0,0), image=b"rootfs-v2"):
    return sign({"version":list(version),"slot_image_sha256":sha256_hex(image),
                 "channel":"stable","signer_key_id":"test1"},KEY), image

class Manifest(unittest.TestCase):
    def test_good_update(self):
        m,img=manifest(); self.assertEqual(check_update(m,KEY,(1,0,0),(1,0,0),img),(True,"ok"))
    def test_tamper_rejected(self):
        m,img=manifest(); m["version"]=[9,9,9]
        self.assertFalse(verify_manifest(m,KEY))
        self.assertEqual(check_update(m,KEY,(1,0,0),(1,0,0),img)[1],"bad signature")
    def test_hash_mismatch(self):
        m,_=manifest(); self.assertEqual(check_update(m,KEY,(1,0,0),(1,0,0),b"evil")[1],"image hash mismatch")
    def test_downgrade_and_floor(self):
        m,img=manifest((1,5,0))
        self.assertIn("not newer",check_update(m,KEY,(2,0,0),(1,0,0),img)[1])
        m2,img2=manifest((2,0,0))
        self.assertIn("floor",check_update(m2,KEY,(1,0,0),(3,0,0),img2)[1])
        self.assertTrue(check_update(m2,KEY,(1,0,0),(3,0,0),img2,recovery=True)[0])

class Slots(unittest.TestCase):
    def test_commit(self):
        s=ABSlots("a"); s.stage("b"); self.assertEqual(s.boot_attempt(),"b"); s.health_pass()
        self.assertEqual((s.active,s.state),("b","committed"))
    def test_refuse_active(self):
        with self.assertRaises(SlotError): ABSlots("a").stage("a")
    def test_auto_rollback(self):
        s=ABSlots("a",max_tries=2); s.stage("b")
        self.assertEqual(s.boot_attempt(),"b"); s.health_fail()
        self.assertEqual(s.boot_attempt(),"b"); s.health_fail()
        self.assertEqual(s.boot_attempt(),"a"); self.assertEqual(s.state,"rolled-back")

class Converter(unittest.TestCase):
    def good(self,**kw):
        d=dict(path="/dev/sdb",model="USB",serial="ABC123XYZ789",size_bytes=64*1024**3,removable=True)
        d.update(kw); return Disk(**d)
    def ok(self,disk,**kw):
        kw.setdefault("backup_attested",True); kw.setdefault("typed_confirmation","XYZ789")
        return evaluate_target(disk,**kw)
    def test_good_disk_passes(self): self.assertEqual(self.ok(self.good()),[])
    def test_guards(self):
        self.assertTrue(any("system" in r for r in self.ok(self.good(is_system=True))))
        self.assertTrue(any("mounted" in r for r in self.ok(self.good(mounted=True))))
        self.assertTrue(any("too small" in r for r in self.ok(self.good(size_bytes=1024))))
        self.assertTrue(any("removable" in r for r in self.ok(self.good(removable=False),mode="usb")))
        self.assertTrue(any("backup" in r for r in evaluate_target(self.good(),typed_confirmation="XYZ789")))
        self.assertTrue(any("serial" in r for r in self.ok(self.good(),typed_confirmation="nope")))
        self.assertTrue(any("battery" in r for r in self.ok(self.good(),on_ac=False,battery_pct=20)))
        self.assertTrue(any("SMART" in r for r in self.ok(self.good(smart_ok=False))))
        self.assertTrue(any("installer" in r for r in self.ok(self.good(),installer_path="/dev/sdb")))

class LuksAndHardening(unittest.TestCase):
    def test_plan(self):
        p=luks_plan("/dev/nvme0n1p4",uuid="u-1",tpm2_pin=True)
        flat=[" ".join(s) for s in p["steps"]]
        self.assertIn("luks2",flat[0]); self.assertIn("argon2id",flat[0])
        self.assertTrue(any("luksHeaderBackup" in s for s in flat))
        self.assertTrue(any("systemd-cryptenroll" in s for s in flat))
        self.assertEqual(p["crypttab"],"valley-data UUID=u-1 none luks")
        with self.assertRaises(ValueError): luks_plan("not-a-device")
    def test_hardening_audit_tempfile(self):
        with tempfile.NamedTemporaryFile("w",suffix=".conf",delete=True) as f:
            f.write("\n".join(f"{k} = {v}" for k,v in BASELINE.items())); f.flush()
            self.assertEqual(audit(pathlib.Path(f.name).read_text()),{})
        drift=audit("kernel.kptr_restrict = 0\n")
        self.assertEqual(drift["kernel.kptr_restrict"]["actual"],"0")
        self.assertIn("kernel.dmesg_restrict",drift)
if __name__=="__main__": unittest.main()
