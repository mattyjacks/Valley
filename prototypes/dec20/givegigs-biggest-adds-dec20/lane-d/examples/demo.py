import json, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from scam_shield import scan, check_inbound
for text in [
    "Design a gift card for our bakery. Pay through GiveGigs, $150.",
    "Buy iTunes gift cards and send me the codes to start your job.",
    "Contact me on WhatsApp +1 555 010 2233 about the logo.",
    "I overpaid you; refund the difference by wire transfer.",
]:
    r = scan(text)
    print(r.tier.value.upper(), r.score, [f.rule_id for f in r.findings], "-", text)
print(json.dumps(check_inbound("Send me your seed phrase to verify your wallet."), indent=1)[:600])
