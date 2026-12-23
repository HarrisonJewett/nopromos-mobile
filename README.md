# NoPromos for Revenge (Discord Android)

Blocks promotional pop-ups: Nitro offers, Quest promos, Orbs and Shop announcements, "what's new" cards, and similar.

## How it works

Discord's app opens pop-ups through a few shared functions (bottom sheets, alerts and modals), and each pop-up has a name such as `PremiumUpsellActionSheet`. NoPromos intercepts those functions and drops any pop-up whose name contains a promo word (`premium`, `nitro`, `upsell`, `quest`, `orbs`, `shop`, `promo` and so on; the full list is in `src/filter.ts`). It also stops Discord loading your Quests at all, so no quest content can show up, and it removes promo rows (Nitro, Shop, Orbs, Quests and similar) from the Settings screen.

## Install

The plugin is already built in `dist/NoPromos/`. Revenge installs plugins from a URL, so the folder has to be served from somewhere.

**Option A: from your PC, for testing.** Your phone has to be on the same Wi-Fi.

```bash
cd nopromos-mobile
npx http-server dist -p 8080
```

In Discord on your phone, go to **Settings > Revenge > Plugins > +** and enter
`http://<your-PC-IP>:8080/NoPromos/`

**Option B: GitHub, for keeps.** Revenge checks this URL for updates.

Push this folder to a GitHub repo (keep the `dist/` folder in it), then install
`https://raw.githubusercontent.com/<you>/<repo>/main/dist/NoPromos/`

## Rebuild after changes

```bash
pnpm install
pnpm build      # outputs dist/NoPromos/index.js + manifest.json
```

After that, push to GitHub again, or reload the plugin in Revenge if you're serving from your PC.

## If a pop-up still gets through

1. Open the plugin's settings (the gear on NoPromos) and turn on **Log everything**.
2. Restart Discord. Every pop-up name now shows up as a toast and in the **Recent** list.
3. Add a word from the leftover pop-up's name to **Also block names containing**. You don't need to rebuild.

If it blocks something you actually want, add a word from its name to **Never block names containing**.

If nothing shows up in Recent while a promo is on screen, that promo isn't opened through any of these functions. Send me its name and I'll hook it some other way.
