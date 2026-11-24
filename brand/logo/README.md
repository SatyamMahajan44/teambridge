# TeamBridge by UFORCE: logo guide

## The idea
Two mecanum wheels with mirrored rollers. A mecanum drivetrain only moves when its wheels are mirrored in pairs, and TeamBridge works the same way: two teams, one partnership. The red wheel is UFORCE and the black wheel is the partner team.

## Files

| Need | File |
|---|---|
| Main logo on light backgrounds | `horizontal-colour.svg` |
| On dark backgrounds | `horizontal-colour-dark.svg` |
| Website header and other small on-screen spots | `horizontal-compact-colour.svg`, `horizontal-compact-colour-dark.svg` (larger "by UFORCE"; the site uses these at 48 px high) |
| Tall spaces (posters, splash screens) | `stacked-colour.svg`, `stacked-colour-dark.svg` |
| Avatar, small spaces | `symbol-colour.svg` (32 px and up), `symbol-small-colour.svg` (below 32 px) |
| Name only | `wordmark-colour.svg` |
| One colour (print, embroidery, laser, engraving) | `*-black.svg`, `*-white.svg`, `*-red.svg` |
| Website and app icons | `web/` (favicon.ico/svg, apple-touch-icon, icon-192/512, maskable-512, `site.webmanifest`, `head-snippet.html`) |
| Presentation | `board/board.html`, slides in `board/slides/` |
| Source | `src/build.py` regenerates every SVG (`python3 build.py` inside `src/`) |

Each layout comes in five versions: `colour`, `colour-dark`, `black`, `white`, `red`. The dark and white versions have transparent backgrounds.

## Colour

| | HEX | RGB | CMYK (approx.) | Pantone (nearest, check against a swatch book) |
|---|---|---|---|---|
| UFORCE red (sampled from UFORCE's logo; confirm against their design files if they have them) | `#BD242A` | 189 36 42 | 0 81 78 26 | 1797 C |
| Ink | `#141414` | 20 20 20 | 0 0 0 92 (rich black for large areas: 60 40 40 100) | Black 6 C |
| White | `#FFFFFF` | 255 255 255 | 0 0 0 0 | n/a |

- Contrast: the red is 6.1:1 on white and 3.0:1 on ink. Both pass for graphics (3:1). Don't use the red for small body text on ink.
- In "by UFORCE" the **U is red**, echoing UFORCE's own wordmark (red U, grey FORCE). The one-colour versions keep it in one colour.
- **Red stays on one wheel only.** In FTC matches the alliances are red and blue, so a fully red mark can read as "red alliance". The all-red version is only for one-colour printing.
- The website uses this red as its accent (`--color-accent` in `src/index.css`). Keep the two in step.

## Clear space and minimum size
- **Clear space:** half a wheel's diameter on every side of the logo.
- **Minimum sizes:**
  - Horizontal lockup: 240 px or 40 mm wide, so "by UFORCE" stays readable.
  - Compact horizontal lockup: 150 px wide (48 px high), for screens only.
  - Stacked lockup: 160 px or 28 mm wide.
  - Symbol: 32 px. Below that, use `symbol-small-*`, which has three rollers and wider gaps. It works down to 16 px.

## Lettering
"TeamBridge" and "by UFORCE" are drawn as custom geometric shapes. They aren't typed in a font, so no font licence applies. Never retype the name in a font to stand in for the logo. For text on the site, keep using the site's own fonts.

## Don't
- Don't make both wheels red, swap the wheel colours, or add blue.
- Don't flip or rotate the symbol. The mirrored roller angles are the idea.
- Don't add outlines, shadows, gradients or glows.
- Don't change the gap between the wheels, the roller count (except the small cut), or the lettering.
- Don't drop "by UFORCE" from the lockups. If space is tight, use the symbol alone.
- Don't use FIRST or FTC logos next to it in a way that suggests endorsement. TeamBridge is independent and not affiliated with FIRST.

## Open items
1. If UFORCE has an official red in its design files, set `RED` in `src/build.py`, re-run the build, and update `--color-accent` in the site.
2. Run a trademark and name search for "TeamBridge" before public launch.
