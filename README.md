# CoreCard

A glassy Android app (phones, foldables and tablets) for logging trading cards of every kind, tracking their market prices, spinning them in 3D and arranging them in virtual binders.

## Features

- **Glass UI you can tune** — Settings → Glass: frosted grain on/off, blur, opacity, colour vibrance, edge highlight, corner roundness, tint and accent colours, plus presets (Crystal, Frosted, Smoked, Aurora, Milk).
- **Live catalogues with images and prices**
  - Pokémon — [pokemontcg.io](https://pokemontcg.io) (TCGplayer market/low/mid/high, Cardmarket trend and sold averages)
  - Magic: The Gathering — [Scryfall](https://scryfall.com) (TCGplayer, Cardmarket)
  - Yu-Gi-Oh! — [YGOPRODeck](https://ygoprodeck.com) (per-printing TCGplayer price, plus eBay, Amazon, CoolStuffInc, Cardmarket)
  - Disney Lorcana — [Lorcast](https://lorcast.com) (TCGplayer)
  - Sports cards (Topps, Panini, Upper Deck…) and any other brand — add manually with a photo (camera or gallery), an image URL, or a quick web image search.
- **Price ticker** across the top of the app with movement since the last refresh; prices auto-refresh on a schedule you choose.
- **eBay** — every card has an *eBay sold prices* button that opens eBay's completed/sold listings for that exact card. Optionally add free eBay developer keys (Settings → eBay) to pull live eBay listing prices (median + lowest) into the app.
- **Brands, sets and decks** — filter and group the collection by brand, set or deck; a card can be in several decks.
- **3D cards** — every card is a real 3D object with thickness: drag to spin with momentum, double-tap to flip to its back (double-faced Magic cards show their real back), foil cards get a holographic sheen.
- **Virtual binders** — 9/4/12/6-pocket pages, single page on phones and a two-page spread with animated 3D page turns on tablets, unfolded foldables and landscape. Swipe to turn pages, tap pockets to place, move or swap cards, or auto-fill from a brand/set/deck. On a foldable spanning the hinge, the spine sits on the hinge.
- **Your data stays on the device** (IndexedDB) with JSON backup/restore through the Android share sheet.

## Screen sizes

Layouts adapt to the space available rather than to device names:

| Width | Navigation |
| --- | --- |
| < 600 dp (phones, foldable cover screens down to 280 dp) | floating bottom bar (icon-only under 360 dp) |
| 600–1023 dp, or any landscape phone | side rail |
| ≥ 1024 dp (tablets, unfolded foldables in landscape) | labelled sidebar |

Sheets become centred dialogs on large screens, safe-area insets are respected edge-to-edge, and the activity handles fold/unfold and rotation without restarting.

## Build

Requires Node 24+, JDK 21 and the Android SDK (platform 37, build-tools 37).

```bash
npm install
npm run dev            # browser preview at http://localhost:5173
npm run android:apk    # builds android/app/build/outputs/apk/debug/app-debug.apk
```

Every push also builds the debug APK on GitHub Actions (*Android APK* workflow → artifact **CoreCard-debug-apk**).

## Notes on price data

- Catalogue prices come from the sources above, which refresh roughly daily; the ticker shows the newest figure available, not tick-by-tick trades.
- eBay only offers sold-price data through its partner-restricted Marketplace Insights API, so in-app eBay figures are current *listings*; the *eBay sold prices* button opens the real sold results on eBay.
- Prices are shown in USD (Cardmarket in EUR, eBay in the marketplace's currency).
