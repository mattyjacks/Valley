# Valley advanced color theory - eye physics (2026 AD)

Matt Dec 20 2026: use color theory to the most advanced degree possible,
saturation, complementary, physics of the eye. Local batch only, nothing
installed or deployed. 15/15 tests pass.

![Swatches](swatches.png)

## The science, applied
- **Perceptual space, not RGB:** all palette math in OKLab/OKLCh (Ottosson).
  Equal steps look equal; hue wheel is perceptually even, unlike HSL where
  "complementary" is a lie for saturated colors.
- **Complementary:** Valley red (#E8112D, ~640nm family) complement is
  cyan-teal (#19D3C5) - the actual physics complement. Split-complementary
  adds gold (#FFB81C) and violet (#8B7CFF). Casual uses full harmony;
  business desaturates and lets gold lead, red demoted to accent.
- **Saturation by area (Helmholtz-Kohlrausch):** saturated color looks
  brighter than gray at equal luminance, so chroma is capped by area:
  field 0.06, panel 0.10, button 0.16, accent/eye-glow 0.24 OKLCh chroma.
  That is why the midnight field is near-achromatic and the red eyes pop.
- **Chromostereopsis:** saturated red beside saturated blue at equal
  lightness vibrates and floats at different depths. Rule: lightness
  separation >= 0.18 OKLCh L, enforced in validatePalette.
- **Simultaneous contrast:** surrounds shift perceived color away from
  themselves; mid-tone text on saturated fields is forbidden, extremes only.
- **Rods and night:** rods peak ~507nm and are nearly blind to deep red.
  Night palette is red-family, low lightness, minimal blue, preserving
  dark adaptation. Evening shift cuts blue (melanopsin ~480nm, melatonin).
- **Color vision deficiency:** protanopia/deuteranopia/tritanopia simulated
  in code; success vs danger must stay distinguishable by lightness under
  all three, and status always carries icon + label, never hue alone.
- **Gamut:** OKLCh chroma-reduction mapping to sRGB (pink ASUS class
  panels, ~sRGB). Never RGB clipping, which shifts hue. Wide-gamut P3
  displays get the same hues with headroom, not different colors.
- **Abney / Bezold effects:** hue held constant in OKLCh across lightness
  ramps and area changes, so brand red is one red at every size and shade.
- **Banding:** dark-blue gradients on 8-bit panels band first; 1-2% dither
  noise in boot/background gradients.
- **Photosensitivity:** luminance flash <= 3/s, no saturated red flash.
- **Adaptation:** designed at D65; neutrals kept near-achromatic so warm
  room light (von Kries adaptation) does not tint the UI.

## Palettes (all pairs validated in tests)
- **Casual:** field #040915, panel #0C1936, ink #FFFFFF, brand #E8112D,
  complement #19D3C5, split gold #FFB81C / violet #8B7CFF.
- **Business:** field #F7F5F0, ink #14161C, brand #B30D24 (accent only),
  complement #0E7C74, gold #9A6B00.
- **Night:** field #0D0205, ink #FFD9DC, red family throughout.
Text pairs >= 4.5:1, graphic accents >= 3:1, CVD-checked.

## Files
- `src/color.mjs` - conversions, gamut mapping, harmony, tonal ramps,
  night/evening shift, CVD simulation, palette validation, RULES.
- `tests/color.test.mjs` - 15/15.
- `swatches.png` - 1366x768 sheet, spelling checked.

## Default themes (Matt Dec 20 2026: make those the default themes)
`src/themes.mjs` + generated `themes.css` / `themes.json`
(`valley-themes-2026.1`), tests `tests/themes.test.mjs` 6/6, packet 21/21.
- Casual outfit defaults to the casual theme, business outfit to the
  business theme; `:root` CSS variables default to casual.
- Deep night (22:00-06:00 local) auto-switches to the rod-preserving
  night theme. An explicit user pin always outranks clock and outfit.
- Surfaces consuming the tokens by default: boot, installer, outfit
  chooser, animated backgrounds, desktop background, Simple Mode,
  Valley Forever, ValleyBook. Background rotation pairs each scene with
  the palette whose complement it carries.
Gates: wiring these tokens into each surface in the batch, pink ASUS
panel proof (real gamut/contrast in room light), CVD user check,
night-mode dogfood. Nothing installed or deployed by this packet.
