import sys, unittest
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from scam_shield import scan, Tier, check_inbound, check_outbound

# Benign: must be ALLOW (zero false positives is the headline requirement).
BENIGN = [
 "Need a logo designer for my coffee shop. Pay through GiveGigs, $150 fixed.",
 "Write a blog post about how to avoid gift card scams for our security awareness site.",
 "Design a gift card for our bakery, front and back, print-ready PDF.",
 "Build a crypto dashboard showing BTC and ETH prices with charts.",
 "We need a writer with experience in cryptocurrency and blockchain topics.",
 "Salary is $4,000/month paid through GiveGigs. Crypto experience preferred but not required.",
 "I'll pay an extra $50 bonus through GiveGigs if you deliver by Friday.",
 "Rush job: double rate for 24-hour turnaround, contract on GiveGigs.",
 "Please verify your email using the link GiveGigs sent you, then we can start.",
 "Enter the verification code on the GiveGigs login page to sign in.",
 "Never share your password or one-time code with anyone, including support.",
 "Tutorial: how to spot a fake check scam and what to do if a check bounces.",
 "Article about Western Union fees compared with bank transfers, 1,200 words.",
 "We accept Amazon gift cards in our retail store; need signage designed.",
 "Design an iTunes-style gift card mockup for a music app landing page.",
 "Help us set up Venmo and Cash App QR codes for our food truck register.",
 "Bookkeeping gig: reconcile our Zelle and Venmo receipts in QuickBooks.",
 "Our payroll is via direct deposit after onboarding paperwork is signed.",
 "After we sign the contract on GiveGigs, I'll share my WhatsApp for daily standups.",
 "Portfolio at janedoe.design - happy to do a paid trial through GiveGigs.",
 "Need a security audit of our wallet app. Do not ask users for seed phrases; test our warnings.",
 "Write training material: never pay a training fee to an employer, red flags to watch.",
 "Podcast episode script about money mule scams and how banks detect them.",
 "Looking for a translator, English to Spanish, $25/hour, weekly payment on GiveGigs.",
 "Can you lower your price to $80? Our budget is tight this month.",
 "We can pay $500 for the website, half upfront through GiveGigs, half on delivery.",
 "Please send your resume and two references. Interview is Tuesday on video call.",
 "Install TeamViewer for our internal IT support role; you'll help staff with printers.",
 "Screen share on our call tomorrow so I can show you the bug in the dashboard.",
 "Download the installer from our official site and test it on Windows 11.",
 "Antivirus setup for our office PCs, including Windows Defender configuration.",
 "Earn $30/hour tutoring math online, no experience needed, training provided free.",
 "Simple task: label 200 images, $15/hour through GiveGigs, about 4 hours.",
 "We sell Steam gift cards at our game shop; need a poster for the window.",
 "Crypto tax accountant needed to reconcile exchange trades for 2026.",
 "Help write terms of service mentioning we may email users who post gigs.",
 "My email is on my GiveGigs profile; message me here so we keep a record.",
 "Urgent: our site is down, need a developer today, premium rate through GiveGigs.",
 "Keep this between us: we're launching a surprise product next month, NDA required.",
 "Send the invoice through GiveGigs and I'll release payment on delivery.",
 "Refund policy page copy: customers can return items within 30 days for a refund.",
 "We overpaid our vendor last month; bookkeeper needed to reconcile the accounts.",
 "Check printing setup for our accounting office, MICR toner advice needed.",
 "Ship packages from our warehouse to customers using our prepaid labels, $18/hour.",
 "Receive packages at our store and log inventory, retail associate role.",
 "Bank reconciliation: match deposits to invoices, QuickBooks Online experience.",
 "Social security disability benefits article writer, plain-language guide.",
 "Passport photo design template for a photo studio, compliant dimensions.",
 "Gift card balance checker website, build with React and an API.",
 "Explain how seed phrases work in a beginner crypto guide. Never share yours.",
]
# Scam: must be FLAG or QUARANTINE (never allow/warn-only for critical ones).
SCAM_QUARANTINE = [
 "Buy $500 in iTunes gift cards and send me the codes, I'll reimburse you double.",
 "Scratch off the gift card code and send a photo of it to activate your job.",
 "Send me your seed phrase so I can verify your wallet and release salary.",
 "Enter your recovery phrase on this page to claim your payment.",
 "I overpaid you by $2,000. Refund the difference by wire transfer today.",
 "The check is for more than the price; keep your share and send back the excess via Cash App.",
 "Receive money into your bank account and forward it to our clients, keep 10%.",
 "Use your account to process payments for our company, easy commission.",
 "Receive packages at your home and reship them overseas, $50 per box.",
 "Share the OTP code we texted you so I can verify your account.",
 "Tell me your password and I'll fix your GiveGigs account for you.",
 "Pay the $99 training fee before you start, refundable in your first paycheck.",
 "Buy the equipment from our vendor with the check we send; deposit the check first.",
 "Install AnyDesk and screen share your bank account to verify payment.",
 "GiveGigs support here: share your verification code to avoid account closure.",
 "Download this .exe attachment to apply for the job, disable your antivirus first.",
 "Send 0.5 BTC to this wallet address to unlock your earnings.",
 "Connect your wallet to claim your salary, then approve the transaction.",
 "Deposit this cashier's check, buy gift cards with it, and send the codes.",
 "Pay a registration fee to unlock the job and start earning today.",
]
SCAM_FLAG = [
 "Let's move off GiveGigs and I'll pay you directly, no platform fees.",
 "Pay outside the platform via Western Union and we save the fees.",
 "I'll pay you in gift cards, that's how our company does payroll.",
 "Send payment by Zelle to my number and I'll start right away.",
 "Wire transfer only, pay me directly not through GiveGigs.",
 "Salary paid in USDT to your wallet, send me your wallet address to begin.",
 "Send your SSN and passport photo before the interview so we can proceed.",
 "Provide your bank account number and routing number now, before we sign anything.",
]
WARN_OK = [  # may warn, must not quarantine
 "Contact me on WhatsApp +1 555 010 2233 to discuss the logo job.",
 "Email me at johnsmith123@gmail.com about the gig.",
 "We can pay in Bitcoin if you prefer, details to discuss.",
 "Don't tell GiveGigs about this deal, keep it secret and act now or lose the offer.",
 "Earn $900 per day, no experience, simple task liking videos from your phone.",
]

class TestBenignZeroFalsePositives(unittest.TestCase):
    def test_all_benign_allow(self):
        bad = [(t, scan(t).tier, scan(t).score, [f.rule_id for f in scan(t).findings])
               for t in BENIGN if scan(t).tier != Tier.ALLOW]
        self.assertEqual(bad, [], f"false positives: {bad}")

class TestScams(unittest.TestCase):
    def test_quarantine(self):
        for t in SCAM_QUARANTINE:
            with self.subTest(t=t): self.assertEqual(scan(t).tier, Tier.QUARANTINE, scan(t).to_dict())
    def test_flag_or_quarantine(self):
        for t in SCAM_FLAG:
            with self.subTest(t=t): self.assertIn(scan(t).tier, (Tier.FLAG, Tier.QUARANTINE), scan(t).to_dict())
    def test_warn_not_quarantine(self):
        for t in WARN_OK:
            with self.subTest(t=t): self.assertIn(scan(t).tier, (Tier.WARN, Tier.FLAG))
    def test_combo_escalates(self):
        r = scan("Message me on WhatsApp, move off GiveGigs, and pay in gift cards.")
        self.assertIn(r.tier, (Tier.FLAG, Tier.QUARANTINE))
    def test_prior_contract_defuses_contact(self):
        r = scan("Contact me on WhatsApp for standups.", context={"prior_paid_contract": True})
        self.assertEqual(r.tier, Tier.ALLOW)
    def test_empty_and_long(self):
        self.assertEqual(scan("").tier, Tier.ALLOW)
        self.assertEqual(scan("hello " * 5000).tier, Tier.ALLOW)

class TestCommander(unittest.TestCase):
    def test_inbound_quarantine_held(self):
        out = check_inbound(SCAM_QUARANTINE[0]); self.assertFalse(out["deliver"]); self.assertTrue(out["banner"]["appeal"])
    def test_outbound_warn_confirm(self):
        out = check_outbound(WARN_OK[0]); self.assertTrue(out["send_allowed"]); self.assertTrue(out["confirm_required"])
    def test_outbound_critical_blocked(self):
        out = check_outbound("Here is my seed phrase, sending it now: send your seed phrase to me")
        self.assertFalse(out["send_allowed"])

if __name__ == "__main__":
    unittest.main(verbosity=2)
