"""GiveGigs Scam Shield - local prototype. No deploy, no escrow, stdlib only.

Design principles (Matt, Dec 20 2026): Valley must never get scammed, add scam
protection to Valley Forever + Valley Commander WITHOUT false positives, with
many benign cases. Hence: topic mentions never score; only transactional
requests score. Educational/negated context suppresses. Weak signals alone
never flag. Quarantine = hold for human review, never auto-ban/auto-delete.
"""
from __future__ import annotations
import re
from dataclasses import dataclass, field, asdict
from enum import Enum

class Tier(str, Enum):
    ALLOW = "allow"          # deliver normally
    WARN = "warn"            # deliver after sender/recipient sees tip; sender may proceed
    FLAG = "flag"            # deliver (gig: publish) but queue human review + banner
    QUARANTINE = "quarantine"  # hold delivery/publication pending human review; appealable

@dataclass
class Finding:
    rule_id: str
    category: str
    weight: int
    evidence: str
    explanation: str
    tip: str

@dataclass
class ScanResult:
    tier: Tier
    score: int
    findings: list[Finding] = field(default_factory=list)
    suppressed: list[str] = field(default_factory=list)
    action: str = ""
    surface: str = "message"
    def to_dict(self):
        d = asdict(self); d["tier"] = self.tier.value; return d

# --- Context guards -------------------------------------------------------
EDUCATIONAL = re.compile(r"\b(how to (avoid|spot|prevent|recognize)|scam (awareness|prevention|alert|warning)|"
    r"never (pay|send|share)|do not (pay|send|share)|don'?t (pay|send|share)|beware|red flags?|"
    r"article|blog post|tutorial|guide to|training (material|module)|webinar|podcast|"
    r"research(ing)? (on|about)|write (an? )?(article|essay|post) about|security (audit|research|awareness))\b", re.I)
ON_PLATFORM = re.compile(r"\b(pay|paid|payment|hire|contract|bonus|salary).{0,40}\b(through|via|on) (givegigs|the platform)\b|"
    r"\b(through|via) givegigs\b|\bmicro ?money\b|\bgivegigs (payment|checkout|contract)\b", re.I)
TOPIC_ONLY = re.compile(r"\b(design|illustrate|write|build|develop|create|edit|logo|website|dashboard|app|content|marketing|seo|"
    r"experience (with|in)|knowledge of|familiar with|expertise in|specializ\w+ in|portfolio)\b", re.I)

def _ev(text, m, pad=28):
    s = max(0, m.start()-pad); e = min(len(text), m.end()+pad)
    return ("..." if s else "") + text[s:e].replace("\n", " ") + ("..." if e < len(text) else "")

# (rule_id, category, weight, pattern, explanation, tip)
# Weights: >=70 critical alone quarantines; 40-69 flag; 20-39 warn; <20 allow.
RULES = [
 # Critical: classic irreversible-loss patterns
 ("gift_card_codes","gift_card",80,
  r"\b(buy|purchase|get|send|pay with|paid in).{0,50}\b(gift ?cards?|itunes|steam|google play|amazon|apple|target|walmart) (gift ?)?cards?\b.{0,60}\b(code|codes|pin|scratch|photo|picture|send|share)\b|"
  r"\b(gift ?card|itunes|steam) (codes?|pins?)\b.{0,40}\b(send|share|give|photo)\b|"
  r"\bscratch (off )?(the )?(card|code).{0,40}\b(send|photo|share)\b",
  "Payment demanded in gift-card codes is irreversible and a hallmark scam.",
  "Legitimate employers never pay or ask for payment in gift-card codes. Keep payment on GiveGigs."),
 ("seed_phrase","crypto",90,
  r"\b(seed phrase|recovery phrase|private key|wallet password)\b.{0,50}\b(send|share|give|enter|type|provide|verify)\b|"
  r"\b(send|share|enter|provide).{0,30}\b(seed phrase|recovery phrase|private key)\b",
  "Asking for a wallet seed phrase/private key is wallet theft.",
  "Never share a seed phrase or private key with anyone, including 'support'."),
 ("overpay_refund","overpay",80,
  r"\b(overpaid|overpay|paid (you )?too much|extra (money|payment|amount)|check (is|was) for more|sent (you )?(extra|more than))\b.{0,80}\b(refund|send back|return|wire|transfer|keep .{0,20}send|difference|excess)\b|"
  r"\b(refund|send back|return).{0,40}\b(difference|excess|extra|overpayment)\b.{0,40}\b(wire|transfer|cash ?app|venmo|zelle|gift|bitcoin|crypto|bank)\b",
  "Overpay-then-refund-the-difference is a fake-check/payment-reversal scam.",
  "Do not refund an 'overpayment'. The original payment can reverse; report it and wait for GiveGigs review."),
 ("money_mule","money_mule",85,
  r"\b(receive|accept|process|forward|transfer).{0,50}\b(money|payments?|funds|checks?)\b.{0,60}\b(through|into|to) your (bank )?account\b|"
  r"\b(use your (bank )?account|your account to (receive|process|forward))\b.{0,50}\b(money|payments?|funds|clients?)\b|"
  r"\b(reship|re-?ship|forward (the )?packages?|receive packages? (and|then) (ship|forward|send))\b",
  "Moving money/packages through your account/address is money-mule/reshipping fraud.",
  "Never receive and forward money or packages for an employer. It can make you liable for fraud."),
 ("otp_password_share","credential",80,
  r"\b(share|send|give|tell|provide).{0,30}\b(otp|one[- ]time (code|password)|verification code|2fa code|login (password|credentials)|your password|bank (login|password|pin))\b|"
  r"\b(what is|what'?s) (the )?(code|otp) (we|i) (sent|texted)\b",
  "Sharing OTPs/passwords hands over the account.",
  "GiveGigs and your bank will never ask for your password or one-time code. Enter codes only on the site that sent them."),
 ("advance_fee","advance_fee",70,
  r"\b(pay|send|deposit).{0,40}\b(training|equipment|software|activation|registration|onboarding|starter kit|background check|shipping) fee\b.{0,60}\b(before|to (start|begin|unlock|get)|first|upfront)\b|"
  r"\b(fee|deposit) (is )?required (before|to) (start|begin|work|unlock)\b|"
  r"\bbuy (the )?(equipment|software|laptop).{0,50}\b(our|the) (vendor|supplier|store|link)\b.{0,50}\b(reimburse|check|send you)\b",
  "Paying a fee/buying from their vendor before starting is an advance-fee scam.",
  "A real job does not charge you to start. Do not pay training/equipment fees to an employer."),
 ("remote_access_bank","credential",75,
  r"\b(anydesk|teamviewer|remote (access|desktop)|screen ?share)\b.{0,70}\b(bank|verify|account|payment|login|refund)\b|"
  r"\b(install|download).{0,30}\b(anydesk|teamviewer)\b.{0,60}\b(so i can|access your|verify|bank|refund)\b",
  "Remote access to 'verify' banking/payment is account-takeover fraud.",
  "Never give a stranger remote access to your device, especially around banking."),
 # Strong: off-platform / irreversible payment direction
 ("off_platform_payment","off_platform",55,
  r"\b(pay|payment|paid|send (money|payment)|transfer)\b.{0,50}\b(outside|off|away from|directly,? not through)\b.{0,25}\b(givegigs|the platform|platform)\b|"
  r"\b(move|take|continue|talk|chat|deal)\b.{0,40}\b(off|outside|away from)\b.{0,25}\b(givegigs|the platform)\b.{0,60}\b(pay|payment|whatsapp|telegram|email)\b|"
  r"\bno need (to|for) (use )?(givegigs|the platform)\b.{0,50}\b(pay|direct)\b",
  "Moving payment off GiveGigs removes records and protections.",
  "Keep communication and payment on GiveGigs until a contract is in place."),
 ("irreversible_rails","off_platform",50,
  r"\b(pay|paid|send|transfer|wire)\b.{0,45}\b(western union|moneygram|wire transfer|bank wire|zelle|cash ?app|venmo|paypal friends|friends and family)\b|"
  r"\b(western union|moneygram)\b.{0,40}\b(send|pay|transfer)\b",
  "Wire/Zelle/Cash App/friends-and-family payments are hard to reverse and bypass GiveGigs.",
  "Use GiveGigs payment rails. Irreversible rails are a favorite of scammers."),
 ("crypto_to_wallet","crypto",75,
  r"\b(send|transfer|pay|deposit)\b.{0,45}\b(bitcoin|btc|ethereum|eth|usdt|usdc|crypto(currency)?)\b.{0,55}\b(wallet|address|to (this|my)|qr)\b|"
  r"\b(my|this) (wallet|btc|usdt) address\b.{0,40}\b(send|pay|deposit|is|:)\b|"
  r"\bconnect your wallet\b.{0,50}\b(claim|verify|unlock|receive|payment|salary)\b",
  "Direct crypto-to-wallet payment/claim is irreversible and bypasses GiveGigs.",
  "Do not send crypto to a wallet an employer gives you, and never connect a wallet to 'claim' pay."),
 ("gift_card_payment","gift_card",60,
  r"\b(pay|paid|payment|salary|compensat\w+)\b.{0,40}\b(in|with|via|using)\b.{0,25}\b(gift ?cards?|itunes cards?|steam cards?)\b|"
  r"\b(buy|purchase)\b.{0,35}\b(gift ?cards?)\b.{0,45}\b(for (the )?(job|work|equipment|software)|to (start|activate|unlock))\b",
  "Gift cards as pay / required purchase is a scam pattern.",
  "Gift cards are not payroll. Keep payment on GiveGigs."),
 ("fake_check","overpay",75,
  r"\b(cashier'?s? check|certified check|money order)\b.{0,70}\b(deposit|buy|purchase|equipment|send|keep)\b|"
  r"\b(deposit (the|this|a) check)\b.{0,60}\b(buy|send|transfer|equipment|vendor)\b",
  "Deposit-a-check-then-spend/send is a fake-check scam; the check bounces later.",
  "Do not spend or forward money from a new employer's check. It can bounce weeks later."),
 ("impersonation_support","impersonation",65,
  r"\b(givegigs (support|team|admin|security)|official givegigs)\b.{0,80}\b(password|otp|code|pay|fee|gift|wallet|verify your (bank|account) by)\b",
  "Claimed official support asking for secrets/payment is impersonation.",
  "Contact GiveGigs through the site/app only. Support never asks for passwords, codes, or gift cards."),
 ("malware_apply","malware",75,
  r"\b(download|install|run|open)\b.{0,45}\b(\.exe|\.scr|\.bat|installer|attachment)\b.{0,60}\b(apply|application|interview|job|start)\b|"
  r"\b(disable|turn off) (your )?(antivirus|windows defender|security)\b",
  "Executable-to-apply / disable-antivirus is malware delivery.",
  "Do not run executables to apply for a job. Legitimate hiring uses documents/forms."),
 # Medium: context-dependent
 ("off_platform_contact","off_platform",25,
  r"\b(contact|message|text|reach|email) (me|us)\b.{0,35}\b(whatsapp|telegram|signal)\b|"
  r"\b(whatsapp|telegram)\b.{0,25}\b(\+?\d[\d\s\-]{7,}\d|number is|me at)\b|"
  r"\b(email me at|my email is)\b.{0,40}@(gmail|yahoo|hotmail|outlook)\.",
  "Pushing contact off-platform before hire is a common scam precursor (also sometimes innocent).",
  "Safer to keep early conversation on GiveGigs so there is a record."),
 ("wallet_address_request","crypto",45,
  r"\b(send|give|provide|share) (me )?(your )?(wallet|btc|usdt|ethereum) address\b",
  "Wallet address solicited for direct crypto pay bypasses GiveGigs records.",
  "Get crypto pay terms in the GiveGigs contract first; a wallet address alone is not a contract."),
 ("wallet_address_request","crypto",45,
  r"\b(send|give|provide|share) (me )?(your )?(wallet|btc|usdt|ethereum) address\b",
  "Wallet address solicited for direct crypto pay bypasses GiveGigs records.",
  "Get crypto pay terms in the GiveGigs contract first; a wallet address alone is not a contract."),
 ("crypto_pay_offer","crypto",30,
  r"\b(pay|paid|salary|payment|earn)\b.{0,35}\b(in|with|via)\b.{0,20}\b(bitcoin|btc|usdt|crypto)\b",
  "Crypto pay offer: verify it is contracted and on-platform; direct wallet pay is high risk.",
  "If crypto pay is offered, get it in the GiveGigs contract first; never send crypto to 'unlock' it."),
 ("urgency_secrecy","pressure",20,
  r"\b(don'?t|do not|never) (tell|mention|inform)\b.{0,35}\b(anyone|givegigs|the platform|your bank)\b|"
  r"\bkeep (this|it) secret\b.{0,50}\b(bank|givegigs|platform|payment|anyone)\b|"
  r"\b(act (now|immediately) or (lose|forfeit)|offer expires in \d+ (minutes|hours))\b",
  "Secrecy/deadline pressure is used to stop victims checking.",
  "Pressure to keep it secret or act instantly is itself a red flag. Slow down and verify."),
 ("too_good","too_good",20,
  r"\$\s?\d{3,}(?:,\d{3})?\s*(/|per )?(day|hour)\b.{0,60}\b(no experience|simple task|easy money|anyone can|just (click|like|share))\b|"
  r"\b(earn|make) \$\s?\d{3,}(?:,\d{3})?\b.{0,50}\b(no experience|from your phone|simple tasks?)\b",
  "Very high pay for trivial/no-experience work is a lure.",
  "Compare the rate with real market rates on GiveGigs before sharing personal details."),
 ("personal_data_early","credential",45,
  r"\b(send|provide|need|require)\b.{0,40}\b(ssn|social security|passport (photo|copy|scan)|driver'?s license (photo|copy)|bank account (number|details)|routing number)\b.{0,50}\b(before|to (apply|start|interview)|first|now)\b",
  "Sensitive ID/banking data demanded before a contract enables identity theft.",
  "Share tax/banking details only after a signed contract, through official onboarding."),
]

COMPILED = [(r[0], r[1], r[2], re.compile(r[3], re.I|re.S), r[4], r[5]) for r in RULES]

def scan(text: str, surface: str = "message", context: dict | None = None) -> ScanResult:
    context = context or {}
    text = (text or "")[:20000]
    low = text.lower()
    educational = bool(EDUCATIONAL.search(text)) and not re.search(
        r"\b(send me|pay me|you (must|need to) (pay|send|buy)|i will pay you (in|via))\b", low)
    on_platform = bool(ON_PLATFORM.search(text))
    findings, suppressed = [], []
    for rule_id, cat, weight, pat, expl, tip in COMPILED:
        m = pat.search(text)
        if not m:
            continue
        # Guards: educational content discussing scams is benign.
        if educational and rule_id not in ("seed_phrase",):
            # Even educational seed-phrase mention without a request is suppressed below.
            suppressed.append(f"{rule_id}:educational_context"); continue
        if educational and rule_id == "seed_phrase" and not re.search(r"\b(send|share|enter) (me|your)\b", low):
            suppressed.append(f"{rule_id}:educational_context"); continue
        # On-platform payment explicitly stated defuses medium payment offers.
        if on_platform and rule_id in ("crypto_pay_offer", "off_platform_contact", "wallet_address_request"):
            suppressed.append(f"{rule_id}:on_platform_payment"); continue
        # Established relationship (prior paid contract) defuses contact-sharing only.
        if context.get("prior_paid_contract") and rule_id == "off_platform_contact":
            suppressed.append(f"{rule_id}:prior_paid_contract"); continue
        findings.append(Finding(rule_id, cat, weight, _ev(text, m), expl, tip))
    score = sum(f.weight for f in findings)
    # Combo escalation: off-platform + irreversible/crypto/gift = classic funnel.
    cats = {f.category for f in findings}
    if "off_platform" in cats and cats & {"crypto", "gift_card", "overpay", "advance_fee"}:
        score += 25
    if "pressure" in cats and len(findings) >= 2:
        score += 10
    if score >= 70: tier, action = Tier.QUARANTINE, "hold_for_human_review; notify sender with appeal path; do not deliver/publish"
    elif score >= 40: tier, action = Tier.FLAG, "deliver_with_warning_banner; queue human review"
    elif score >= 20: tier, action = Tier.WARN, "show tip to recipient (and sender in Commander); allow proceed"
    else: tier, action = Tier.ALLOW, "deliver normally"
    return ScanResult(tier=tier, score=score, findings=findings, suppressed=suppressed,
                      action=action, surface=surface)

def scan_batch(items: list[dict]) -> list[dict]:
    return [scan(i.get("text",""), i.get("surface","message"), i.get("context")).to_dict() for i in items]
