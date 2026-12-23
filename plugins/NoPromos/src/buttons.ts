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
/** "Shop Menu" / "Quests button" / "Shop tab" all compare as "shop" / "quests". */
const SUFFIX = /(menu|button|tab|icon)$/;
const normLabel = (s: string) => {
    const n = norm(s);
    const stripped = n.replace(SUFFIX, "");
    return stripped || n;
};

let names: string[] = [];
function refreshNames() {
    names = String(storage.buttonNames ?? "").split(",").map(normLabel).filter(Boolean);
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

interface Verdict { hide: boolean; label: string; }

function inspect(props: any): Verdict | null {
    if (!props || typeof props.onPress !== "function") return null;

    const texts: string[] = [];
    for (const k of LABEL_PROPS) if (typeof props[k] === "string") texts.push(props[k]);
    collectText(props.children, texts, 3);
    const icons = iconNames(props);
    const label = texts[0] ?? (icons[0] ? `icon:${icons[0]}` : "(no label)");

    let hide = false;
    if (storage.hideButtons && names.length > 0) {
        hide = texts.some(t => names.includes(normLabel(t)))
            || icons.some(i => names.some(n => i.includes(n)));
    }
    return { hide, label };
}

/** With logging on, wrap onPress so a tap records the button's label. */
function withPressLogging(el: any, label: string) {
    const orig = el?.props?.onPress;
    if (typeof orig !== "function") return el;
    return {
        ...el,
        props: {
            ...el.props,
            onPress: (...a: any[]) => {
                try { record("tap", label, false); } catch { /* ignore */ }
                return orig(...a);
            },
        },
    };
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
            const v = inspect(args[1]);
            if (!v) return ret;
            if (v.hide) return null;
            if (storage.logButtons) return withPressLogging(ret, v.label);
        } catch { /* never break rendering */ }
        return ret;
    };
    unpatches.push(after("jsx", runtime, hook));
    if (runtime.jsxs) unpatches.push(after("jsxs", runtime, hook));
}

export { refreshNames as refreshButtonNames };
