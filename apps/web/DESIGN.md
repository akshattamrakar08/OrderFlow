# OrderFlow web design language

One set of rules for every screen. The tokens live in `src/styles/_tokens.scss`, the shared roles
and patterns in `src/styles/_language.scss`. `src/design-language.spec.ts` checks the rules that
can be checked, so a stylesheet that drifts fails `yarn test`.

## Principles

1. **Visual hierarchy.** One thing per screen is the loudest: a single filled accent button, the
   page title, or the number that matters. Everything else is quieter (muted text, outlined or
   soft buttons).
2. **Eight-point grid.** Spacing is `--s-1..7` = 4, 8, 16, 24, 32, 48, 64 px. Padding, margin and
   gap are only 0, 1, 2, 4 or multiples of 8 (4 is the half step).
3. **Four font sizes.** `--fs-1` 12, `--fs-2` 16, `--fs-3` 20, `--fs-4` 32 px, with matching line
   heights `--lh-1..4`. Weights are 400, 600, 700. Use the roles `.t-display`, `.t-title`,
   `.t-strong`, `.t-body`, `.t-caption` before writing a size.
4. **60-30-10.** 60 percent warm paper (`--bg`, `--surface-2`), 30 percent surface and ink
   (`--surface`, `--text`, `--muted`, `--border`), at most 10 percent accent orange (`--accent`).
   Green, amber and red (`--ok`, `--warn`, `--danger`) only say something about status. Measured
   on screenshots of the home, orders, inventory, profile and sign-in screens: paper 24-81 %,
   white surface 10-70 %, ink 1-6 %, accent 0-6 %. The spec checks that the only chromatic colours
   are the accent and the three status colours. No purple.
5. **Layered glass.** Content sits on solid `.card` surfaces. What floats over content is glass in
   three layers: `.glass-1` bars (top bar, tab bar, sidebar), `.glass-2` sheets, `.glass-3` toasts.
   Higher layers blur more and cast bigger shadows.
6. **Ambient light.** A slow warm glow drifts behind the page (`body::before`, `--glow-a/b/c`),
   so glass has something to blur. It stops under `prefers-reduced-motion`.

## Motion

Timings are `--dur-1` 120 ms, `--dur-2` 240 ms, `--dur-3` 400 ms; curves `--ease` and `--spring`.
Anything that can be interrupted is a transition or a Web Animation that starts from where the
element is now, never a keyframe that must finish.

| #   | Motion                   | Where                                                                   |
| --- | ------------------------ | ----------------------------------------------------------------------- |
| 01  | Button press             | `.press`, `appButton` (scale .96)                                       |
| 02  | Tab indicator            | tab bar and sidebar `.mark`, moved by `--at` and `--n`                  |
| 03  | Number counter           | `app-counter` (basket total, quantities)                                |
| 04  | Expanding cards          | `app-expand` (inventory details)                                        |
| 06  | Mouse spotlight          | `appSpotlight` (cards)                                                  |
| 07  | Icon morphing            | `app-icon-morph` (theme sun/moon, password eye, plus/minus, plus/check) |
| 08  | Expanding buttons        | `app-add-control` (round plus grows into minus, count, plus)            |
| 09  | Slide direction          | `NavDirection` and the view transitions in `_motion.scss`               |
| 10  | Animated sorting         | `appFlip` on the inventory list                                         |
| 11  | Drag and drop            | `appDraggable` (drag a basket line onto the bin)                        |
| 12  | Interruptible animations | transitions everywhere; `appFlip` and `appDraggable` pick up mid-flight |
| 13  | Animated undo            | `Toast.undoable` (draining bar and Undo)                                |
| +   | 3D tilt                  | `appTilt` (hero art and home tiles lean toward the mouse, no library)   |

## Shared patterns (do not restyle per page)

`.page`, `.card`, `.back`, `.list`, `.empty` and `.badge`, `.retry`, `.more`, `.toggle`, `.fab`,
`.chip` (colours itself from `data-level` / `data-status`), `.segmented`, `.list-row`, `.alert`,
`.swipe-item`, `.swipe-actions`, `.swipe-row`. `app-list-state` is the loading, error, empty and list
frame every list screen uses. A page stylesheet only holds what is truly its own.
List screens use `PagedList` (`core/paged-list.ts`) for loading, refresh, "load more" and errors.

## Images

SVG only, drawn in the palette: `public/logo.svg` (also the favicon and app icons),
`public/img/hero.svg`, `empty-orders.svg`, `empty-stock.svg`, `empty-basket.svg`.

## Checklist for a new screen

- Uses `.page` and a `.t-title`; one primary action.
- No font size, spacing, colour or radius of its own: tokens only.
- Interactive things have `.press` or a transition; lists that reorder use `appFlip`.
- Empty and error states exist (`.empty`, `.retry`).
- Touch targets are at least `--tap` (48 px). Focus is visible. Motion respects reduced motion.
