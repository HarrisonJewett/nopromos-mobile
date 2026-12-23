/*
 * Removes tappable buttons (e.g. the Quests / Shop buttons on your profile)
 * by watching every element Discord creates through the JSX runtime.
 *
 * A button is removed when it has an onPress handler and either
 *  - its label / accessibility label / inner text equals one of the configured names, or
 *  - its icon's asset name contains one of them (works in any language).
 */
import { logger } from "@vendetta";
import { findByProps } from "@vendetta/metro";
import { after } from "@vendetta/patcher";
import { storage } from "@vendetta/plugin";
import { getAssetByID } from "@vendetta/ui/assets";

import { record } from "./filter";

const LABEL_PROPS = ["accessibilityLabel", "label", "title", "text"];
const ICON_PROPS = ["icon", "source", "iconSource"];

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

let names: string[] = [];
function refreshNames() {
    names = String(storage.buttonNames ?? "").split(",").map(norm).filter(Boolean);
}

const assetNameCache = new Map<number, string>();
function assetName(id: unknown): string {
    if (typeof id !== "number") return "";
    let n = assetNameCache.get(id);
    if (n === undefined) {
        try { n = norm(getAssetByID(id)?.name ?? ""); } catch { n = ""; }
        assetNameCache.set(id, n);
    }
    return n;
}

/** Collect short strings from a few levels of children (button text). */
function collectText(node: any, out: string[], depth: number) {
    if (depth < 0 || node == null || out.length > 6) return;
    if (typeof node === "string") { if (node.length <= 40) out.push(node); return; }
    if (Array.isArray(node)) { for (const c of node) collectText(c, out, depth); return; }
    const p = node.props;
    if (!p) return;
    for (const k of LABEL_PROPS) if (typeof p[k] === "string") out.push(p[k]);
    collectText(p.children, out, depth - 1);
}

function iconNames(props: any): string[] {
    const out: string[] = [];
    for (const k of ICON_PROPS) {
        const v = props[k];
        if (typeof v === "number") out.push(assetName(v));
        else if (typeof v?.props?.source === "number") out.push(assetName(v.props.source));
    }
    return out.filter(Boolean);
}

const loggedLabels = new Set<string>();

function shouldHide(props: any): boolean {
    if (!props || typeof props.onPress !== "function") return false;

    const texts: string[] = [];
    for (const k of LABEL_PROPS) if (typeof props[k] === "string") texts.push(props[k]);
    collectText(props.children, texts, 3);
    const icons = iconNames(props);

    if (storage.logButtons) {
        const label = texts[0] ?? (icons[0] ? `icon:${icons[0]}` : "");
        if (label && !loggedLabels.has(label) && loggedLabels.size < 200) {
            loggedLabels.add(label);
            record("button", label, false);
        }
    }

    if (!storage.hideButtons || names.length === 0) return false;
    if (texts.some(t => names.includes(norm(t)))) return true;
    if (icons.some(i => names.some(n => i.includes(n)))) return true;
    return false;
}

export function patchButtons(unpatches: (() => unknown)[]) {
    refreshNames();
    let runtime: any;
    try { runtime = findByProps("jsx", "jsxs"); } catch { /* not found */ }
    if (!runtime?.jsx) {
        logger.warn("Couldn't find the JSX runtime; profile buttons won't be hidden");
        return;
    }

    const hook = (args: any[], ret: any) => {
        try {
            if (shouldHide(args[1])) return null;
        } catch { /* never break rendering */ }
        return ret;
    };
    unpatches.push(after("jsx", runtime, hook));
    if (runtime.jsxs) unpatches.push(after("jsxs", runtime, hook));
}

export { refreshNames as refreshButtonNames };
