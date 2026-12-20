"""Valley Commander / Valley Forever integration adapter (local prototype).

Commander calls check_outbound() before sending a user-composed message and
check_inbound() before surfacing a received gig/message. Warn = smart chip +
optional voice line, user may proceed. Flag = banner + review queue.
Quarantine = held, no user override, appeal button only. Never auto-ban.
"""
from .detector import scan, Tier

def _chip(r):
    if r.tier == Tier.ALLOW: return None
    top = max(r.findings, key=lambda f: f.weight) if r.findings else None
    return {"type": "scam_shield", "tier": r.tier.value, "score": r.score,
            "label": {"warn": "Check this first", "flag": "Possible scam - review queued",
                      "quarantine": "Held for safety review"}[r.tier.value],
            "tip": top.tip if top else "", "rule_id": top.rule_id if top else None,
            "can_proceed": r.tier == Tier.WARN,
            "appeal": r.tier in (Tier.FLAG, Tier.QUARANTINE)}

def check_inbound(text, surface="message", context=None):
    r = scan(text, surface, context)
    return {"deliver": r.tier != Tier.QUARANTINE, "banner": _chip(r),
            "voice_line": (r.findings[0].tip if r.tier in (Tier.FLAG, Tier.QUARANTINE) and r.findings else None),
            "result": r.to_dict()}

def check_outbound(text, surface="message", context=None):
    """Protect the sender too: stops a user being coached into sending codes."""
    r = scan(text, surface, context)
    return {"send_allowed": r.tier in (Tier.ALLOW, Tier.WARN),
            "confirm_required": r.tier == Tier.WARN, "chip": _chip(r),
            "voice_line": (f"Hold on - {r.findings[0].tip}" if r.tier != Tier.ALLOW and r.findings else None),
            "result": r.to_dict()}
