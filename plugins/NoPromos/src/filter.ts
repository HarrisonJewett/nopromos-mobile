import { storage } from "@vendetta/plugin";

/**
 * Pop-ups are opened with a name ("key") such as "PremiumUpsellActionSheet".
 * Anything whose name contains one of these words gets blocked.
 */
export const DEFAULT_BLOCK = [
    "premium", "nitro", "upsell", "paywall", "trial", "perk", "offer",
    "quest", "orbs", "shop", "collectible", "storefront",
    "promo", "marketing", "campaign", "spotlight", "whatsnew", "changelog",
    "referral", "boostupsell",
];

/**
 * Settings rows are identified by keys like "PREMIUM" or "COLLECTIBLES_SHOP".
 * Rows whose key contains one of these words are removed from the settings screen.
 */
export const DEFAULT_SETTINGS_HIDE = [
    "premium", "nitro", "shop", "collectible", "orbs", "quest",
    "perk", "upsell", "referral", "storefront",
];

/** Names containing these are never blocked, even if they match above. */
export const DEFAULT_ALLOW: string[] = [];

export interface SeenEntry {
    time: number;
    via: string;
    key: string;
    blocked: boolean;
}

export function initStorage() {
    storage.blockSheets ??= true;
    storage.blockAlerts ??= true;
    storage.blockModals ??= true;
    storage.starveQuests ??= true;
    storage.hideSettings ??= true;
    storage.hideButtons ??= true;
    storage.buttonNames ??= "Quests, Shop";
    storage.logButtons ??= false;
    storage.notifyBlocked ??= true;
    storage.logAll ??= false;
    storage.extraBlock ??= "";
    storage.extraAllow ??= "";
    storage.seen ??= [];
}

const splitList = (s: string) =>
    s.split(",").map(x => normalize(x)).filter(Boolean);

/** Lowercase, drop separators, and remove "request" so it can't match "quest". */
function normalize(s: string): string {
    return String(s ?? "")
        .toLowerCase()
        .replace(/request/g, "")
        .replace(/[^a-z0-9]/g, "");
}

export function shouldBlock(key: unknown): boolean {
    if (typeof key !== "string" || !key) return false;
    const k = normalize(key);
    const allow = [...DEFAULT_ALLOW, ...splitList(storage.extraAllow)];
    if (allow.some(w => k.includes(w))) return false;
    const block = [...DEFAULT_BLOCK, ...splitList(storage.extraBlock)];
    return block.some(w => k.includes(w));
}

export function shouldHideSetting(key: unknown): boolean {
    if (typeof key !== "string" || !key) return false;
    const k = normalize(key);
    const allow = [...DEFAULT_ALLOW, ...splitList(storage.extraAllow)];
    if (allow.some(w => k.includes(w))) return false;
    const hide = [...DEFAULT_SETTINGS_HIDE, ...splitList(storage.extraBlock)];
    return hide.some(w => k.includes(w));
}

const MAX_SEEN = 40;

export function record(via: string, key: string, blocked: boolean) {
    const seen: SeenEntry[] = storage.seen ?? [];
    seen.unshift({ time: Date.now(), via, key, blocked });
    if (seen.length > MAX_SEEN) seen.length = MAX_SEEN;
    storage.seen = seen;
}
