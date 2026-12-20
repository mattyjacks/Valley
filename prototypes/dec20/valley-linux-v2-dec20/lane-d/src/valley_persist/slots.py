class SlotError(Exception): pass
class ABSlots:
    """A/B state machine mirroring systemd-boot boot-counting semantics."""
    def __init__(self, active="a", max_tries=3):
        self.active=active; self.max_tries=max_tries
        self.pending=None; self.tries_left=0; self.state="committed"; self.good={active}
    @property
    def inactive(self): return "b" if self.active=="a" else "a"
    def stage(self, target):
        if target==self.active: raise SlotError("refuse writing active slot")
        if target not in ("a","b"): raise SlotError("unknown slot")
        self.pending=target; self.tries_left=self.max_tries; self.state="pending"
    def boot_attempt(self):
        """Return slot to boot; auto-rollback when tries exhausted."""
        if self.state!="pending": return self.active
        if self.tries_left<=0:
            self.pending=None; self.state="rolled-back"; return self.active
        self.tries_left-=1; return self.pending
    def health_pass(self):
        if self.state!="pending": raise SlotError("no pending slot to commit")
        self.active=self.pending; self.good.add(self.active); self.pending=None; self.state="committed"
    def health_fail(self):
        if self.state!="pending": raise SlotError("no pending slot")
        if self.tries_left<=0: self.pending=None; self.state="rolled-back"
