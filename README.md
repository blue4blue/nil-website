# NIL website

The NIL home page (`/`) and join page (`/join/`), implemented from the Claude Design canvas
"NIL — لندینگ خانه" (https://claude.ai/artifact/5XVhBf9gT27bHUawNShDpq). Persian, right to left, set in Yekan Bakh.

Plain HTML, CSS and JavaScript, bundled with Vite. No framework.

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # static site in dist/, works from any folder or sub-path
```

## Layout

| Path | What |
| --- | --- |
| `index.html`, `join/index.html` | Page markup; all copy lives here |
| `src/styles/` | NIL design tokens, Yekan Bakh `@font-face`, shared base |
| `src/pages/home/home.css` | Home page styles, including the tablet/phone and short-screen rules |
| `src/pages/home/hero-geometry.js` | Pure layout of the hero: the NIL sign unfolding into the card carousel |
| `src/pages/home/home-page.js` | Home page behaviour: one-section-per-step paging (wheel, swipe, keys), carousel, value/services/steps states |
| `src/pages/join/` | Join form styles and validation |
| `src/assets/` | Fonts, logos, bank and merchant logos, illustrations |

The home page moves one full-screen section per wheel gesture, swipe or arrow key, as in the design.
The value section (desktop) and the services list step through their items before the page moves on.

Merchant orbits: each logo is placed by `--i` (its position on the ring) and the ring's `--n` (how many it holds).
To add one, append an `<li class="br" style="--i: N">` to a ring in `index.html` and raise that ring's `--n`.

## Not wired up yet

- The join form validates and shows its confirmation but sends nothing. Add the API call in `src/pages/join/main.js`.
- Placeholder links carried over from the design: ورود, دربارهٔ ما, فرصت‌های شغلی and the social icons (all `#top`),
  and the terms link on the join form (points home).
- Two bank logos are labelled only «لوگوی بانک» in the design (`banks/unnamed-1.png`, `banks/unnamed-2.png`);
  give them the bank's name as file name and `alt`.
