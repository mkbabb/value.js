// SERVED MODEL: claude-opus-5-5
//
// X.P.W6.b — the semantic actions of `color.bbnf`: each colour production becomes a `ColorNode`,
// the absolute `CssColor` it names or the reason it names none. Channel SCALES and CLAMPS are
// css-color-4's parsed-value rules (the same posture X.P.W3/W5 ruled for the seam, PB-03/PB-04):
//
//   rgb    r g b   number 0..255 · 100% = 255 · clamped [0, 255]                        §5.1
//   hsl    s l     100% = 1 · a bare number n reads n% · clamped [0, 1]                  §7
//   hwb    w b     as hsl's s l                                                          §8
//   lab    L       100% = 100 · clamped [0, 100] ·  a b  100% = 125                      §9.1
//   lch    L as lab · C 100% = 150, clamped >= 0 · h                                     §9.2
//   oklab  L       100% = 1 · clamped [0, 1]    ·  a b  100% = 0.4                       §9.3
//   oklch  L as oklab · C 100% = 0.4, clamped >= 0 · h                                   §9.4
//   color()        100% = 1 · never clamped (§10.1)
//   alpha          100% = 1 · clamped [0, 1]                                             §4.2
//   hue            a number is degrees; an angle is read in degrees; never clamped        §4.3
//
// A math function's result censors NaN to the lower bound and ±∞ to the range's bounds
// (css-values-4 §10.9 as css-color-4 applies it; a hue's non-finite value is 0). What cannot be
// resolved at parse time — `var()`, a font-relative length, `currentcolor`, `light-dark()`, a
// relative colour — answers `color_context_required`, the contract value.js already carries.

import type { Result } from "../../foundation/result";
import type { ColorIssue } from "../../color/index";
import {
    a98Rgb, displayP3, displayP3Linear, hsl, hwb, lab, lch, linearSrgb, oklab, oklch, prophotoRgb, rec2020, rgb, xyz, xyzD50,
} from "../../color/index";
import type { Alpha, Channel } from "../../value";
import { NAMED_COLORS } from "../named-colors";
import type { CssColor, CssColorSpace } from "../types";
import type { Actions } from "./generated/grammar";
import type { Env, NoneToken, Numeric, Quantity } from "./math";
import { NONE, bindUnder, quantity } from "./math";
import type { HueMethod, MixItem } from "./mix";
import { placeIn, resolveColorMix, spaceOf } from "./mix";

export type ColorNode =
    | Readonly<{ kind: "color"; color: CssColor }>
    | Readonly<{ kind: "context" }>
    | Readonly<{ kind: "invalid"; expected: string }>;

type Component = Numeric | NoneToken;

const CONTEXT_NODE: ColorNode = Object.freeze({ kind: "context" });
/** The colour grammar's failure record: internal, read once where it is published (`../index`), so not frozen (see `Refused`). */
const invalid = (expected: string): ColorNode => ({ kind: "invalid", expected });
/**
 * A colour enters the parse here and only here (a space's factory, or `color-mix()`'s resolution), so
 * it is frozen here, with its channels: every node a parse publishes is built frozen (`../result`).
 */
const colorNode = (color: CssColor): ColorNode => {
    Object.freeze(color.channels);
    return Object.freeze({ kind: "color", color: Object.freeze(color) });
};

/** The colour keywords whose value depends on the document (css-color-4 §6.3–§6.4). */
const CONTEXT_KEYWORDS: ReadonlySet<string> = new Set([
    "currentcolor", "accentcolor", "accentcolortext", "activetext", "buttonborder", "buttonface",
    "buttontext", "canvas", "canvastext", "field", "fieldtext", "graytext", "highlight",
    "highlighttext", "linktext", "mark", "marktext", "selecteditem", "selecteditemtext", "visitedtext",
]);

/** A channel's reading rule (the header's table). */
type Reading = Readonly<{
    percent?: number;       // the value 100% reads as; absent → a percentage is refused
    number?: number;        // a bare number's multiplier; absent → a number is refused
    numberIsPercent?: true; // a bare number n reads exactly as n% (hsl/hwb, §7 · §8)
    angle?: boolean;        // an <angle> is admitted (hue)
    min?: number;
    max?: number;
}>;

/** One component under `reading`: its channel value, or the node that refuses the colour. */
function readChannel(component: Component, reading: Reading): Channel | ColorNode {
    if (component.kind === "none") return "none";
    if (component.kind === "unresolved") {
        return component.reason === "context" ? CONTEXT_NODE : invalid(component.reason === "keyword" ? "channel keyword outside a relative colour" : "calculation type");
    }
    let value: number;
    const type = component.type === "number" && reading.numberIsPercent === true ? "percentage" : component.type;
    if (type === "percentage" && reading.percent !== undefined) value = (component.value * reading.percent) / 100;
    else if (type === "number" && reading.number !== undefined) value = component.value * reading.number;
    else if (type === "angle" && reading.angle === true) value = component.value;
    else return invalid(reading.angle === true ? "<hue>" : "<number> or <percentage>");
    if (reading.angle === true) return Number.isFinite(value) ? value : 0;
    const lo = reading.min ?? -Infinity;
    const hi = reading.max ?? Infinity;
    if (Number.isNaN(value)) return Number.isFinite(lo) ? lo : 0;
    return Math.min(hi, Math.max(lo, value));
}

const RGB: Reading = { percent: 255, number: 1, min: 0, max: 255 };
const UNIT: Reading = { percent: 1, numberIsPercent: true, min: 0, max: 1 };
const UNIT_PCT: Reading = { percent: 1, min: 0, max: 1 };
const HUE: Reading = { number: 1, angle: true };
const ALPHA: Reading = { percent: 1, number: 1, min: 0, max: 1 };
const LAB_L: Reading = { percent: 100, number: 1, min: 0, max: 100 };
const LAB_AB: Reading = { percent: 125, number: 1 };
const LCH_C: Reading = { percent: 150, number: 1, min: 0 };
const OK_L: Reading = { percent: 1, number: 1, min: 0, max: 1 };
const OK_AB: Reading = { percent: 0.4, number: 1 };
const OK_C: Reading = { percent: 0.4, number: 1, min: 0 };
const COLOR_FN: Reading = { percent: 1, number: 1 };

type Factory = (a: Channel, b: Channel, c: Channel, alpha: Alpha) => Result<CssColor, ColorIssue>;

/** A colour function's parts, where the grammar puts them: three channels, then the alpha or `undefined`. */
type Channels = readonly [Component, Component, Component, Component | undefined];

/**
 * Three channels and an optional alpha read under their rules, then built by the space's
 * factory. The first refusal wins, in source order; a factory's refusal is a syntax refusal.
 */
function build([a, b, c, alpha]: Channels, readings: readonly [Reading, Reading, Reading], alphaReading: Reading, factory: Factory): ColorNode {
    const x = readChannel(a, readings[0]);
    if (typeof x === "object") return x;
    const y = readChannel(b, readings[1]);
    if (typeof y === "object") return y;
    const z = readChannel(c, readings[2]);
    if (typeof z === "object") return z;
    const w = alpha === undefined ? 1 : readChannel(alpha, alphaReading);
    if (typeof w === "object") return w;
    const made = factory(x, y, z, w);
    return made.ok ? colorNode(made.value) : invalid(made.error.code);
}

/**
 * A hex colour's digits (css-color-4 §5.2) as its `rgb` colour: the digits are read ONCE as one integer and
 * the channels taken from it — a 3/4-digit form's nibble `n` is the byte `n × 17` (`#abc` = `#aabbcc`). The
 * grammar's `hex` admits exactly 3, 4, 6 or 8 hex digits, so the integer is < 2³² and `>>>` reads it exactly.
 */
function hexColor(token: string): ColorNode {
    const n = token.length - 1;
    const v = parseInt(token.slice(1), 16);
    let r: number, g: number, b: number, a = 255;
    if (n === 6) { r = v >>> 16; g = (v >>> 8) & 255; b = v & 255; }
    else if (n === 8) { r = v >>> 24; g = (v >>> 16) & 255; b = (v >>> 8) & 255; a = v & 255; }
    else if (n === 3) { r = (v >>> 8) * 17; g = ((v >>> 4) & 15) * 17; b = (v & 15) * 17; }
    else { r = (v >>> 12) * 17; g = ((v >>> 8) & 15) * 17; b = ((v >>> 4) & 15) * 17; a = (v & 15) * 17; }
    const made = rgb(r, g, b, a / 255);
    return made.ok ? colorNode(made.value) : invalid(made.error.code);
}

/** A keyword colour: named (§6.1), `transparent` (§6.2), or one that depends on the document. */
export function keywordColor(token: string): ColorNode {
    const key = token.toLowerCase();
    if (key === "transparent") return hexColor("#00000000");
    if (CONTEXT_KEYWORDS.has(key)) return CONTEXT_NODE;
    const named = NAMED_COLORS[key];
    return typeof named === "string" ? hexColor(named) : invalid("<named-color>");
}

type Readings = readonly [Reading, Reading, Reading];
const COLOR_FNS: Readings = [COLOR_FN, COLOR_FN, COLOR_FN];
const BYTES = (x: Channel): Channel => (x === "none" ? x : x * 255);
/** `color()`'s spaces (§10), each by the `CssColorSpace` member that holds it (`./mix` `spaceOf`). */
const PREDEFINED: Readonly<Partial<Record<CssColorSpace, Factory>>> = {
    rgb: (a, b, c, alpha) => rgb(BYTES(a), BYTES(b), BYTES(c), alpha),
    "srgb-linear": linearSrgb, "display-p3": displayP3, "display-p3-linear": displayP3Linear, "a98-rgb": a98Rgb,
    "prophoto-rgb": prophotoRgb, rec2020, xyz, "xyz-d50": xyzD50,
};
/** `color(<space> …)`: the grammar admits only the names `PREDEFINED` holds. */
const predefined = (space: string, parts: Channels): ColorNode =>
    build(parts, COLOR_FNS, ALPHA, PREDEFINED[spaceOf(space.toLowerCase())] as Factory);

/**
 * A relative colour's function (css-color-5 §4.1): its channel keywords, one letter each, with the factor
 * each keyword's value carries (§4.1: hsl/hwb's percentages resolve to <number>s 0..100, sRGB's `color()`
 * channels to 0..1), and the readings and factory its own function would apply.
 */
type RelativeFn = Readonly<{ names: string; readings: Readings; factory: Factory; scale?: readonly [number, number, number] }>;
/** A function of three channels: how a relative colour reads it, and where they differ, how the function itself does. */
type ChannelFn = RelativeFn & Readonly<{ space: CssColorSpace; own?: Readings; legacy?: Readings }>;
//  A relative sRGB-family colour is not clamped to the sRGB gamut: its origin may lie outside it, and it
//  serializes as `color(srgb …)` there (css-color-5 §4.2; WPT color-computed-relative-color.html). `rgb()`,
//  `hsl()` and `hwb()` themselves clamp (§5.1, §7, §8); `rgb()` and `hsl()` alone have a comma form.
const RGB_OPEN: Reading = { percent: 255, number: 1 };
const UNIT_OPEN: Reading = { percent: 1, numberIsPercent: true };
const SRGB: Readings = [RGB, RGB, RGB];
const HUE_UNITS: Readings = [HUE, UNIT, UNIT];
const HUE_OPEN: Readings = [HUE, UNIT_OPEN, UNIT_OPEN];
const PERCENTS = [1, 100, 100] as const;
const RGB_FN: ChannelFn = { space: "rgb", names: "rgb", readings: [RGB_OPEN, RGB_OPEN, RGB_OPEN], factory: rgb, own: SRGB, legacy: SRGB };
const HSL_FN: ChannelFn = { space: "hsl", names: "hsl", readings: HUE_OPEN, factory: hsl, scale: PERCENTS, own: HUE_UNITS, legacy: [HUE, UNIT_PCT, UNIT_PCT] };
const HWB_FN: ChannelFn = { space: "hwb", names: "hwb", readings: HUE_OPEN, factory: hwb, scale: PERCENTS, own: HUE_UNITS };
const LAB_FN: ChannelFn = { space: "lab", names: "lab", readings: [LAB_L, LAB_AB, LAB_AB], factory: lab };
const LCH_FN: ChannelFn = { space: "lch", names: "lch", readings: [LAB_L, LCH_C, HUE], factory: lch };
const OKLAB_FN: ChannelFn = { space: "oklab", names: "lab", readings: [OK_L, OK_AB, OK_AB], factory: oklab };
const OKLCH_FN: ChannelFn = { space: "oklch", names: "lch", readings: [OK_L, OK_C, HUE], factory: oklch };
/** `channelHead` admits exactly these names, in either case: the letters that tell them apart choose the function, so no name is copied. */
function channelHead(head: string): ChannelFn {
    const letter = (i: number) => String.fromCharCode(head.charCodeAt(i) | 32);
    switch (letter(0)) {
        case "r": return RGB_FN;
        case "h": return letter(1) === "s" ? HSL_FN : HWB_FN;
        case "l": return letter(1) === "a" ? LAB_FN : LCH_FN;
        default: return letter(3) === "a" ? OKLAB_FN : OKLCH_FN;
    }
}
const isType = (type: string, c: Component): boolean => c.kind === "quantity" && c.type === type;

/** A sequence's parts, as against a record an action built. `Array.isArray` is the check an engine compiles to a tag test. */
const isParts = Array.isArray as (value: unknown) => value is readonly unknown[];
/** A relative colour's parts: its origin, then its components. */
type Relative = Readonly<{ from: ColorNode | Numeric; comps: Channels }>;
/** The comma form's later parts, marked apart from the modern form's. */
type Tail = readonly [Component, Component, Component | undefined];
type LegacyTail = Readonly<{ legacy: Tail }>;

/** `rgb()`/`rgba()`, `hsl()`/`hsla()`, `hwb()`, `lab()`, `lch()`, `oklab()`, `oklch()` over three channels and an alpha. */
function channelFn([fn, parsed]: readonly [ChannelFn, Relative | readonly [Component, Tail | LegacyTail]]): ColorNode {
    if (!isParts(parsed)) return relativeColor(parsed, fn.space, fn);
    const [first, tail] = parsed;
    if (isParts(tail)) return build([first, tail[0], tail[1], tail[2]], fn.own ?? fn.readings, ALPHA, fn.factory);
    const [second, third, alpha] = tail.legacy;
    const parts: Channels = [first, second, third, alpha];
    const has = (type: string) => isType(type, first) || isType(type, second) || isType(type, third);
    //  No `none`; in rgb() no number beside a percentage (§5.1).
    if (fn.legacy === undefined || parts.some((c) => c?.kind === "none") || fn.space === "rgb" && has("percentage") && has("number")) return invalid("color");
    return build(parts, fn.legacy, ALPHA, fn.factory);
}

/**
 * css-color-5 §4 — a relative colour, resolved at parse when its origin is absolute (COHESION §0hv DR-c):
 * the origin converts to the function's space, its channels and `alpha` bind the keywords, and each
 * component (a literal, `none`, a keyword or a calculation over them) is read as the function itself reads
 * it. A component the origin is missing carries forward to its analogous one, as a mix's does (§4.2 over
 * css-color-4 §13.2): its keyword alone is `none`, and reads 0 inside a calculation. A context origin
 * (`currentcolor`, a system colour, `var()`, `light-dark()`) keeps `color_context_required`; a refused
 * origin refuses (X.P.W10 `.r10`).
 */
function relativeColor({ from: origin, comps }: Relative, space: CssColorSpace, fn: RelativeFn): ColorNode {
    const from = asColorNode(origin);
    if (from.kind !== "color") return from;
    const { ch, alpha } = placeIn(from.color, space);
    const bound = new Map<string, Channel>([["alpha", alpha], ...ch.map((v, i): [string, Channel] =>
        [fn.names.charAt(i), v === "none" ? v : v * (fn.scale?.[i] ?? 1)])]);
    const env: Env = (key) => {
        const v = bound.get(key);
        return v === undefined ? v : quantity("number", v === "none" ? 0 : v);
    };
    const read = (c: Component): Component =>
        c.kind === "none" || (c.kind === "unresolved" && c.name !== undefined && bound.get(c.name) === "none") ? NONE : bindUnder(c, env);
    const [a, b, c, given] = comps;
    //  An omitted alpha is the origin's (`/ alpha`).
    return build([read(a), read(b), read(c), given === undefined ? alpha === "none" ? NONE : quantity("number", alpha) : read(given)],
        fn.readings, ALPHA, fn.factory);
}

/** `color(from <color> <space> …)`: a relative colour in the space it names. */
function spaceRelative([from, named, comps]: readonly [ColorNode | Numeric, string, Channels]): ColorNode {
    const space = spaceOf(named.toLowerCase());
    return relativeColor({ from, comps }, space, {
        names: space.startsWith("xyz") ? "xyz" : "rgb", readings: COLOR_FNS, factory: PREDEFINED[space] as Factory,
        ...(space === "rgb" ? { scale: [1 / 255, 1 / 255, 1 / 255] as const } : {}),
    });
}

/**
 * css-color-5 §7 `contrast-color()`: white or black, whichever has the higher WCAG 2.x contrast with the
 * colour; its alpha is not read. White wins where `1.05 / (Y + 0.05) >= (Y + 0.05) / 0.05`, a tie included:
 * at a luminance (the colour's XYZ Y) of at most √0.0525 − 0.05.
 */
function contrastColor(of: ColorNode | Numeric): ColorNode {
    const node = asColorNode(of);
    if (node.kind !== "color") return node;
    const y = placeIn(node.color, "xyz").ch[1];
    return hexColor(y === "none" || y <= Math.sqrt(0.0525) - 0.05 ? "#fff" : "#000");
}

/** A colour position's node: a bare `var()` (an unresolved numeric) is a context colour. */
export function asColorNode(node: ColorNode | Numeric): ColorNode {
    if (node.kind === "unresolved") return node.reason === "context" ? CONTEXT_NODE : invalid("<color>");
    if (node.kind === "quantity") return invalid("<color>");
    return node;
}

/** A parsed `<color-interpolation-method>`: its space and hue method, and its keywords as authored (`words`). */
export type MixMethodNode = Readonly<{ kind: "method"; space: string; hue?: HueMethod; words: readonly string[] }>;
type MixItemNode = Readonly<{ kind: "mixItem"; color: ColorNode; percent?: Numeric }>;

/** The first refusing node among `nodes`: a syntax refusal outranks a context one. */
function firstRefusal(nodes: readonly ColorNode[]): ColorNode | null {
    return nodes.find((n) => n.kind === "invalid") ?? nodes.find((n) => n.kind === "context") ?? null;
}

/** css-color-5 §3: a parsed `color-mix()` — its method, its first item, the rest — as the colour it computes to. */
function colorMix([method, first, rest]: readonly [MixMethodNode | undefined, MixItemNode, readonly MixItemNode[]]): ColorNode {
    const items = [first, ...rest];
    const refused = firstRefusal(items.map((item) => item.color));
    if (refused !== null) return refused;
    const mixItems: MixItem[] = [];
    for (const item of items) {
        const color = (item.color as Extract<ColorNode, { kind: "color" }>).color;
        if (item.percent === undefined) { mixItems.push({ color }); continue; }
        const q = item.percent;
        if (q.kind === "unresolved") return q.reason === "context" ? CONTEXT_NODE : invalid("<percentage [0,100]>");
        if (q.type !== "percentage") return invalid("<percentage [0,100]>");
        //  A literal outside [0, 100] is not a <percentage [0,100]>; a calculation clamps into it.
        if (q.math !== true && (q.value < 0 || q.value > 100)) return invalid("<percentage [0,100]>");
        const p = Number.isNaN(q.value) ? 0 : Math.min(100, Math.max(0, q.value));
        mixItems.push({ color, percentage: p });
    }
    const resolved = resolveColorMix({
        ...(method === undefined ? {} : { space: method.space.toLowerCase() }),
        ...(method?.hue === undefined ? {} : { hue: method.hue }),
        items: mixItems,
    });
    return resolved === null ? invalid("<finite-number>") : colorNode(resolved);
}

const mixItem = (color: ColorNode | Numeric, percent: Numeric | undefined): MixItemNode =>
    Object.freeze({ kind: "mixItem", color: asColorNode(color), ...(percent === undefined ? {} : { percent }) });

/**
 * `color.bbnf`'s semantic actions, by production. Each receives its rule's value where the grammar
 * puts it (positional sequences: an unmatched optional keeps its `undefined` slot).
 */
export const colorActions = {
    channelFn: { kind: "map", fn: channelFn },
    channelColor: { kind: "map", fn: channelFn },
    channelHead: { kind: "map", fn: channelHead },
    legacy: { kind: "map", fn: (tail: Tail): LegacyTail => ({ legacy: tail }) },
    spaceChannels: { kind: "map", fn: ([space, a, b, c, alpha]: readonly [string, ...Channels]) => predefined(space, [a, b, c, alpha]) },
    hex: { kind: "map", fn: hexColor },
    colorKeyword: { kind: "map", fn: keywordColor },
    relative: { kind: "map", fn: ([from, comps]: readonly [ColorNode | Numeric, Channels]): Relative => ({ from, comps }) },
    spaceRelative: { kind: "map", fn: spaceRelative },
    contrastColor: { kind: "map", fn: contrastColor },
    lightDark: { kind: "map", fn: ([light, dark]: readonly [ColorNode | Numeric, ColorNode | Numeric]): ColorNode =>
        [asColorNode(light), asColorNode(dark)].find((n) => n.kind === "invalid") ?? CONTEXT_NODE },
    hueMethod: { kind: "groups", fn: (hue: string, word: string) => [hue, word] },
    mixPolar: { kind: "map", fn: ([space, hue]: readonly [string, readonly [string, string] | undefined]): MixMethodNode =>
        Object.freeze({ kind: "method", space, ...(hue === undefined ? { words: [space] } : { words: [space, ...hue], hue: hue[0].toLowerCase() as HueMethod }) }) },
    mixRect: { kind: "map", fn: (space: string): MixMethodNode => Object.freeze({ kind: "method", space, words: [space] }) },
    mixMethod: { kind: "map", fn: ([word, method]: readonly [string, MixMethodNode]): MixMethodNode =>
        Object.freeze({ ...method, words: Object.freeze([word, ...method.words]) }) },
    mixLead: { kind: "map", fn: ([percent, color]: readonly [Numeric, ColorNode | Numeric]) => mixItem(color, percent) },
    mixTrail: { kind: "map", fn: ([color, percent]: readonly [ColorNode | Numeric, Numeric | undefined]) => mixItem(color, percent) },
    colorMix: { kind: "map", fn: colorMix },
} as const satisfies Partial<Actions>;
