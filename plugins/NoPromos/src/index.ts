import { logger } from "@vendetta";
import { findByProps } from "@vendetta/metro";
import { FluxDispatcher } from "@vendetta/metro/common";
import { before, instead } from "@vendetta/patcher";
import { storage } from "@vendetta/plugin";
import { showToast } from "@vendetta/ui/toasts";

import { cancelRecord, initStorage, record, shouldBlock, shouldHideSetting } from "./filter";
import { patchButtons } from "./buttons";
import Settings from "./Settings";

type Unpatch = () => unknown;
const unpatches: Unpatch[] = [];

/** How a pop-up gets its name, per opener. */
type KeyOf = (args: any[]) => unknown;

interface Opener {
    label: string;
    setting: string;
    props: string[];
    fn: string;
    keyOf: KeyOf;
}

const nameOf = (c: any) => c?.displayName ?? c?.name ?? c?.type?.displayName ?? c?.type?.name;

const OPENERS: Opener[] = [
    // Bottom sheets: openLazy(importPromise, key, props)
    { label: "sheet", setting: "blockSheets", props: ["openLazy", "hideActionSheet"], fn: "openLazy", keyOf: a => a[1] },
    // Alerts: openAlert(key, element)
    { label: "alert", setting: "blockAlerts", props: ["openAlert", "dismissAlert"], fn: "openAlert", keyOf: a => a[0] },
    // Modals: pushModal({ key, modal }) or pushModal(key, ...)
    {
        label: "modal", setting: "blockModals", props: ["pushModal", "popModal"], fn: "pushModal",
        keyOf: a => (typeof a[0] === "string" ? a[0] : a[0]?.key ?? nameOf(a[0]?.modal?.component ?? a[0]?.component)),
    },
    { label: "modal", setting: "blockModals", props: ["openModal", "closeModal"], fn: "openModal", keyOf: a => (typeof a[0] === "string" ? a[0] : nameOf(a[0])) },
    { label: "modal", setting: "blockModals", props: ["openModalLazy", "closeModal"], fn: "openModalLazy", keyOf: a => a[1]?.modalKey ?? a[1] },
];

function handle(via: string, setting: string, key: unknown): boolean {
    const keyStr = typeof key === "string" ? key : String(key ?? "(unnamed)");
    const blocked = !!storage[setting] && shouldBlock(keyStr);

    if (blocked || storage.logAll) record(via, keyStr, blocked);
    if (blocked) {
        logger.log(`Blocked ${via}: ${keyStr}`);
        if (storage.notifyBlocked) showToast(`NoPromos blocked: ${keyStr}`);
    } else if (storage.logAll) {
        showToast(`NoPromos saw ${via}: ${keyStr}`);
    }
    return blocked;
}

function patchOpener(o: Opener) {
    let mod: any;
    try {
        mod = findByProps(...o.props);
    } catch { /* not found */ }
    if (!mod || typeof mod[o.fn] !== "function") {
        logger.warn(`Couldn't find ${o.fn}; skipping`);
        return;
    }
    unpatches.push(
        instead(o.fn, mod, (args: any[], orig: (...a: any[]) => any) => {
            let key: unknown;
            try { key = o.keyOf(args); } catch { /* ignore */ }
            if (handle(o.label, o.setting, key)) return;
            return orig(...args);
        })
    );
}

/**
 * Quests: drop the "here are your quests" events so the Quest store stays empty,
 * which also removes quest cards, badges and promos that read from it.
 */
const QUEST_ACTION = /^QUESTS?_/;

function patchDispatcher() {
    if (!FluxDispatcher?.dispatch) return;
    unpatches.push(
        instead("dispatch", FluxDispatcher, (args: any[], orig: (...a: any[]) => any) => {
            const type = args[0]?.type;
            if (storage.starveQuests && typeof type === "string" && QUEST_ACTION.test(type)) {
                if (storage.logAll) record("event", type, true);
                return Promise.resolve();
            }
            return orig(...args);
        })
    );
}

/**
 * Settings screen: Discord builds it with createList({ sections: [{ settings: [KEYS] }] }).
 * Remove promo keys in place (same arrays, so Revenge's own section still gets added).
 */
const loggedSettingKeys = new Set<string>();

function filterSections(sections: any[]) {
    for (const section of sections) {
        const keys = section?.settings;
        if (!Array.isArray(keys)) continue;
        for (let i = keys.length - 1; i >= 0; i--) {
            const key = keys[i];
            const hide = shouldHideSetting(key);
            if (storage.logAll && typeof key === "string" && !loggedSettingKeys.has(key)) {
                loggedSettingKeys.add(key);
                record("setting", key, hide);
            }
            if (hide) keys.splice(i, 1);
        }
    }
    // Drop sections we emptied (keep sections that were empty to begin with).
    for (let i = sections.length - 1; i >= 0; i--) {
        if (Array.isArray(sections[i]?.settings) && sections[i].settings.length === 0) sections.splice(i, 1);
    }
}

function patchSettings() {
    let listModule: any;
    try { listModule = findByProps("createList"); } catch { /* not found */ }
    if (!listModule?.createList) {
        logger.warn("Couldn't find createList; settings rows won't be hidden");
        return;
    }
    unpatches.push(
        before("createList", listModule, (args: any[]) => {
            const sections = args[0]?.sections;
            if (storage.hideSettings && Array.isArray(sections)) {
                try { filterSections(sections); } catch (e) { logger.error("Filtering settings failed", e); }
            }
        })
    );
}

export default {
    onLoad() {
        initStorage();
        // Button logging only lasts until the next restart, so it can never get stuck on.
        storage.logButtons = false;
        storage.findMode = false;
        for (const o of OPENERS) {
            try { patchOpener(o); } catch (e) { logger.error(`Patching ${o.fn} failed`, e); }
        }
        try { patchDispatcher(); } catch (e) { logger.error("Patching dispatcher failed", e); }
        try { patchSettings(); } catch (e) { logger.error("Patching settings failed", e); }
        try { patchButtons(unpatches); } catch (e) { logger.error("Patching buttons failed", e); }
    },
    onUnload() {
        cancelRecord();
        for (const u of unpatches.splice(0)) {
            try { u(); } catch { /* ignore */ }
        }
    },
    settings: Settings,
};
