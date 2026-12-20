# Valley Linux on refurbished Chromebooks - can we sell them?

Research Dec 20, 2026. No order placed. Not legal advice; counsel review before launch.

## Short answer
Yes, generally: buy legitimately owned, deprovisioned x86_64 Chromebooks, refurbish them, replace ChromeOS with Valley Linux via UEFI Full ROM firmware, and sell as refurbished/modified hardware with prominent disclosure and our own warranty. Do not market as a Google/Chromebook product, imply endorsement, promise ChromeOS/Android/Play, or claim manufacturer warranty.

## Trademark / naming
- First-sale + nominative fair use generally allows truthful resale description: "Refurbished Dell Chromebook 3100 laptop, converted to Valley Linux. ChromeOS removed."
- Product name should be ours: "ValleyBook" / "Valley Linux Laptop (refurbished Dell ... hardware)" - not "Valley Chromebook" as brand, no Google/Chrome logos in marketing, no "official/certified".
- Keep OEM model/serial labels for identification/service. A Valley skin is fine; do not remove regulatory/FCC labels.
- Disclaimer: "Not affiliated with or endorsed by Google, Dell/HP/Lenovo. Chromebook and ChromeOS are trademarks of Google; OEM names are trademarks of their owners, used only to identify the refurbished hardware."
- Authorized-reseller terms for new Chrome products do not govern genuine used hardware resale, but marketplace brand policies (Amazon/eBay/Shopify) can still gate listings.

## Sourcing gates (hard)
- Proof of title/invoice chain; never school/employer managed, forced re-enrollment, stolen, leased, or locked devices. MrChromebox docs: managed/enrolled = you do not own it, do not modify without express written permission.
- Verify deprovisioned/unenrolled, developer mode allowed, HWID/board on MrChromebox supported list (board name controls support, not retail model).
- x86_64 Intel/AMD only; ARM unsupported by MrChromebox.
- Minimum sellable spec: 8GB RAM preferred (4GB only budget tier), 64GB+ storage preferred (32GB marginal, 16GB reject), battery >=80% health or replaced, charger included, wifi/audio/mic/camera/touchpad/keyboard tested.
- Data wipe + serial log, battery swelling inspection, cosmetic grade photos.

## Firmware paths
1. Crostini Linux inside ChromeOS: safest/legal simplest, but not Valley Linux OS, AUE limits, Play/Android remain - not the product.
2. RW_LEGACY dual boot: reversible, no WP disable usually, but developer-mode warning screen + Ctrl+L every boot - poor retail UX, support burden.
3. UEFI Full ROM (recommended product): coreboot+edk2 via MrChromebox, ChromeOS removed, boots like normal PC. Requires developer mode + hardware write-protect disable (screw/jumper/battery disconnect/SuzyQable CR50/gsctool Ti50), stock firmware backup per serial, brick risk, unsupported, may void OEM warranty. 1-3h first-time incl OS install; batch process must automate/QC.
- Audio is main Linux risk: chrultrabook audio script, AVS max98357a speaker-damage warning, keyboard top-row remap, touchscreen/sleep/USB-C variance by board. One golden board only at launch.
- Licenses: comply GPL/coreboot/Debian source-offer + notices, firmware blob terms, Valley license; do not redistribute ChromeOS.

## Warranty / consumer law
- Assume OEM warranty void/expired after firmware change; say so plainly. We become warrantor.
- Offer own written limited warranty (recommend 90-day minimum, 1-year premium) + 30-day returns; publish full text pre-sale (Magnuson-Moss; >$15 online disclosure), label Limited, state battery/charger/accidental coverage, who pays shipping.
- Implied warranty of merchantability applies to merchant sellers of used goods in most states; "as-is" needs conspicuous compliant disclaimer and some states restrict it - do not rely on as-is for a branded product.
- FTC: disclose used/refurbished/modified clearly at point of sale; "refurbished" has no federal electronics definition, so define our test/replace standard. No "like new" unless true.
- Sales tax nexus, shipping lithium-battery rules, state e-waste/recycling, privacy/data-wipe records, product-liability insurance as volume grows. SSI/benefits counsel on revenue routing (existing gate).

## Pricing evidence (Dec 2026 search)
- Bulk older education lots: roughly $17-45/unit in 100-1000 lots (HP 11 G4/G5/G6, Lenovo 100e), often B/C grade, chargers/AUE/battery uncertain.
- Refurb retail: $99.95 Dell 3100 4/16-32, $149 Acer 311 4/32 Excellent 90-day warranty >=80% battery, $149.99 HP x360 G3, $179.99 Acer 315 8/128.
- Suggested Valley pricing: $149 budget 4/32 (only if performance honest), $199 standard 8/64, $249-299 premium 8/128+ 1-year warranty. Include charger, Valley setup, support; quota/credits bundle optional.
- Unit economics target: acquire <=$45 standard board, parts/charger <=$15, labor/QC/pack/ship reserve, warranty reserve 8-12%, payment/platform fees; do not launch if landed+reserve >55% of price.

## Launch plan
1. Pick ONE golden board (supported UEFI, 8/64+, good audio, cheap parts). Buy 3-5 samples only with Matt approval - no order in this research.
2. Convert, 30-day dogfood: sleep, wifi, audio/mic, camera, updates, recovery USB, battery.
3. Listing copy + warranty + returns counsel review; Shopify draft inactive like USB.
4. Pilot 10 units, support/warranty tracking, then scale.

Sources: docs.mrchromebox.tech supported devices/getting started; support.google.com developer mode/wipe; developers.google.com/style/trademarks; tradeloop bulk listings; Best Buy/Channel Insider refurb pricing Nov-Dec 2026; FTC/Magnuson-Moss summaries.
