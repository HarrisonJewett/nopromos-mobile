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
const ICON_PROPS = ["icon", "source", "iconSource", "IconComponent", "Icon"];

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
        else if (typeof v === "function") out.push(norm(v.displayName ?? v.name ?? ""));
        else if (typeof v?.type === "function") out.push(norm(v.type.displayName ?? v.type.name ?? ""));
    }
    return out.filter(Boolean);
}

/*
 * Find mode: report any element that mentions one of the configured names, in
 * any prop, its component name or its icon, with or without an onPress. This
 * finds buttons whose label and tap handler live somewhere name matching can't see.
 */
const found = new Set<string>();

function typeName(t: any): string {
    if (typeof t === "string") return t;
    return t?.displayName ?? t?.name ?? t?.type?.displayName ?? t?.type?.name ?? t?.render?.name ?? "?";
}

function findScan(type: any, props: any) {
    if (found.size >= 40 || names.length === 0) return;
    const tn = typeName(type);
    const hits: string[] = [];

    const tnn = norm(tn);
    if (names.some(n => tnn.includes(n))) hits.push(`component`);
    if (props) {
        for (const k in props) {
            const v = props[k];
            if (typeof v === "string" && v.length <= 60 && names.includes(normLabel(v))) hits.push(`${k}="${v}"`);
        }
        if (iconNames(props).some(i => names.some(n => i.includes(n)))) hits.push("icon");
    }
    if (hits.length === 0) return;

    const keys = props ? Object.keys(props).filter(k => k !== "children").slice(0, 8).join(",") : "";
    const entry = `${tn} [${hits.join(" ")}] props: ${keys}${props && typeof props.onPress === "function" ? " (tappable)" : ""}`;
    if (found.has(entry)) return;
    found.add(entry);
    record("find", entry, false);
}

/*
 * Replacement for hidden elements. Revenge's patcher keeps the original return
 * value when an after-hook returns null (it uses `??`), so instead of null we
 * hand back the same element pointed at a component that renders nothing.
 */
function Nothing() { return null; }
const hidden = (el: any) => (el && typeof el === "object" ? { ...el, type: Nothing, ref: null, props: {} } : el);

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
            if (storage.findMode) findScan(args[0], args[1]);
            const v = inspect(args[1]);
            if (!v) return ret;
            if (v.hide) return hidden(ret);
            if (storage.logButtons) return withPressLogging(ret, v.label);
        } catch { /* never break rendering */ }
        return ret;
    };
    unpatches.push(after("jsx", runtime, hook));
    if (runtime.jsxs) unpatches.push(after("jsxs", runtime, hook));
}

export { refreshNames as refreshButtonNames };
