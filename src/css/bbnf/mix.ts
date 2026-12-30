// SERVED MODEL: claude-opus-5-5
//
// X.P.W6.b — css-color-5 §3 `color-mix()`: THE RESOLUTION. Ported whole from X.P.W5.c's resolver
// (parse-that `ec18f4b`, WPT computed 887/887; evidence `docs/tranches/X/parse-that/evidence/W6/
// retired-seam/typescript/src/css/color-mix.mjs`), typed, and fed by the BBNF grammar's
// `colorMix` rule. It is arithmetic over parsed values, never a reader of source text.
//
// Every step is the specification's, cited where it is taken:
//   css-values-5 §6.1  "normalize mix percentages" (the force-normalization flag set, leftover)
//   css-color-5  §3.3  the item stack, the progress `b / (a + b)` (0.5 when the sum is 0), the
//                      alpha multiplier, and Oklab as the default space (§3.1)
//   css-color-4  §13   interpolation: analogous components carried forward (§13.2), powerless
//                      components to missing on conversion (§4.4), missing components filled
//                      from the other colour (§13.3), premultiplied alpha (§13.4), the four hue
//                      fix-ups (§13.5)
//
// Every conversion is the colour model's own (`../../color/anchors`, css-color-4 §18's sample code). A mix
// works in the `CssColorSpace` member that holds its interpolation space: `srgb` is `rgb` (0..255; the
// interpolation is linear, so its scale does not matter) and `xyz-d65` is `xyz`. So a missing component
// stays missing through the mix (css-color-4 §13.2), and the result is a `CssColor` as it stands.

import { CONVERSION_ANCHORS, HUE_INDEX, SRGB_ENCODED_ANCHORS } from "../../color/anchors";
import type { CssColor, CssColorSpace } from "../types";

type Ch = number | "none";
type Ch3 = [Ch, Ch, Ch];
type Placed = Readonly<{ ch: Ch3; alpha: Ch }>;

/**
 * Each channel's analogous category (css-color-4 §13.2's table): Reds r,x · Greens g,y · Blues b,z ·
 * Lightness L · Colorfulness C,S · Hue H · Opponent A · Opponent O. A blank is a channel with no analog
 * (HWB's whiteness and blackness). Any space not named here is an RGB or XYZ one.
 */
const CATEGORIES: Readonly<Partial<Record<CssColorSpace, string>>> = {
    lab: "LAO", oklab: "LAO", lch: "LCH", oklch: "LCH", hsl: "HCL", hwb: "H  ",
};
const categories = (space: CssColorSpace): string => CATEGORIES[space] ?? "RGB";
const hueOf = (space: CssColorSpace): 0 | 2 | undefined => HUE_INDEX[space as keyof typeof HUE_INDEX];

/** The model space a `<color-space>` name is held in (css-color-4 §10: `xyz` is `xyz-d65`). */
export const spaceOf = (name: string): CssColorSpace => (name === "srgb" ? "rgb" : name === "xyz-d65" ? "xyz" : name) as CssColorSpace;

type Encoded = keyof typeof SRGB_ENCODED_ANCHORS;
/**
 * `channels` in `space`. srgb, hsl and hwb are one gamut in three coordinate systems (css-color-4 §7.1,
 * §8.1 define hsl() and hwb() as transformations OF sRGB), so a conversion among them goes through encoded
 * sRGB directly: routing it through XYZ manufactures a hue (`white` returns as 1 ± 1e-16 per channel and
 * §7.2's saturation divides that noise by `1 - light`).
 */
function convert(from: CssColorSpace, to: CssColorSpace, channels: readonly number[]): readonly number[] {
    return from in SRGB_ENCODED_ANCHORS && to in SRGB_ENCODED_ANCHORS
        ? SRGB_ENCODED_ANCHORS[to as Encoded].fromEncoded(SRGB_ENCODED_ANCHORS[from as Encoded].toEncoded(channels))
        : CONVERSION_ANCHORS[to].fromXYZ(CONVERSION_ANCHORS[from].toXYZ(channels as never));
}

/** §4.4: whether a CONVERTED colour's hue is powerless, at the space's ε: conversion noise is not a hue. */
const POWERLESS: Readonly<Partial<Record<CssColorSpace, (b: number, c: number) => boolean>>> = {
    hsl: (sat) => sat <= 1e-5, hwb: (white, black) => white + black >= 1 - 1e-5,
};

/**
 * §13.2 then §4.4: the carried-forward components are identified FIRST (from the source's missing
 * channels, individually by category and then as the remaining analogous set), the colour is
 * converted with every missing channel as 0, a powerless hue produced by the conversion becomes
 * missing (its noise chroma ≤ ε zeroed), and the carried components are re-inserted as missing.
 * A colour already IN the space is not converted, so nothing about it turns powerless.
 */
export function placeIn(color: CssColor, space: CssColorSpace): Placed {
    const source = color.channels as Readonly<Ch3>;
    if (color.space === space) return { ch: [...source], alpha: color.alpha };
    const ch = [...convert(color.space, space, source.map((v) => (v === "none" ? 0 : v)))] as Ch3;
    const hue = hueOf(space);
    if (space === "hsl" && (ch[1] as number) < 0) {
        //  §7.2: an out-of-gamut colour's negative saturation is the opposite hue's positive one.
        ch[0] = mod360((ch[0] as number) + 180);
        ch[1] = -(ch[1] as number);
    }
    if (hue !== undefined) {
        const [, b, c] = ch as [number, number, number];
        if (POWERLESS[space]?.(b, c) ?? b <= (space === "lch" ? 0.0015 : 0.000004)) {
            ch[hue] = "none";
            if (space !== "hwb") ch[1] = 0;
        }
    }
    if (!source.includes("none")) return { ch, alpha: color.alpha };
    const src = [...categories(color.space)];
    const dst = [...categories(space)];
    src.forEach((cat, i) => { if (cat !== " " && source[i] === "none" && dst.includes(cat)) ch[dst.indexOf(cat)] = "none"; });
    const rest = src.flatMap((cat, i) => (cat === " " || !dst.includes(cat) ? [source[i]] : []));
    if (rest.length > 0 && rest.every((v) => v === "none")) dst.forEach((cat, j) => { if (cat === " " || !src.includes(cat)) ch[j] = "none"; });
    return { ch, alpha: color.alpha };
}

const mod360 = (h: number): number => ((h % 360) + 360) % 360;

export type HueMethod = "shorter" | "longer" | "increasing" | "decreasing";

/** §13.5 — the hue fix-up, over two present hues already constrained to [0, 360). */
function fixHues(h1: number, h2: number, method: HueMethod): [number, number] {
    const d = h2 - h1;
    switch (method) {
        case "longer":
            if (d > 0 && d < 180) h1 += 360;
            else if (d > -180 && d <= 0) h2 += 360;
            break;
        case "increasing":
            if (d < 0) h2 += 360;
            break;
        case "decreasing":
            if (d > 0) h1 += 360;
            break;
        default: //                                                 shorter, the default (§13.5)
            if (d > 180) h1 += 360;
            else if (d < -180) h2 += 360;
    }
    return [h1, h2];
}

/** §13.3 fill, §13.5 fix-up, §13.4 premultiply, interpolate at `t`, un-premultiply. */
function interpolate(a: Placed, b: Placed, t: number, space: CssColorSpace, method: HueMethod): Placed {
    const hue = hueOf(space);
    const or = (x: Ch, y: Ch): Ch => (x === "none" ? y : x);
    const fill = (x: Ch3, y: Ch3): Ch3 => [or(x[0], y[0]), or(x[1], y[1]), or(x[2], y[2])];
    const A = fill(a.ch, b.ch);
    const B = fill(b.ch, a.ch);
    const aAlpha = or(a.alpha, b.alpha);
    const bAlpha = or(b.alpha, a.alpha);
    if (hue !== undefined) {
        const h1 = A[hue];
        const h2 = B[hue];
        if (h1 !== "none" && h2 !== "none") [A[hue], B[hue]] = fixHues(mod360(h1), mod360(h2), method);
    }
    const premultiply = (ch: Ch3, alpha: Ch): Ch3 =>
        alpha === "none" ? ch : ch.map((x, i) => (x === "none" || i === hue ? x : x * alpha)) as Ch3;
    const P = premultiply(A, aAlpha);
    const Q = premultiply(B, bAlpha);
    const lerp = (i: 0 | 1 | 2): Ch => {
        const x = P[i];
        const y = Q[i];
        return x === "none" || y === "none" ? "none" : x + (y - x) * t;
    };
    const ch: Ch3 = [lerp(0), lerp(1), lerp(2)];
    const alpha = aAlpha === "none" || bAlpha === "none" ? "none" : aAlpha + (bAlpha - aAlpha) * t;
    const out: Ch3 = alpha === "none" || alpha === 0 ? ch : ch.map((x, i) => (x === "none" || i === hue ? x : x / alpha)) as Ch3;
    if (hue !== undefined) {
        const h = out[hue];
        if (h !== "none") out[hue] = mod360(h);
    }
    return { ch: out, alpha };
}

/* ── css-values-5 §6.1 and css-color-5 §3.3 ─────────────────────────────────────────────────── */

/** "normalize mix percentages" with the force-normalization flag set: `{ weights, leftover }`, in %. */
export function normalizeMixPercentages(percentages: readonly (number | undefined)[]): { weights: number[]; leftover: number } {
    const given = percentages.filter((p): p is number => p !== undefined);
    const specifiedSum = given.length === 0 ? 0 : Math.min(100, given.reduce((s, p) => s + p, 0));
    const omitted = percentages.length - given.length;
    const weights = percentages.map((p) => (p === undefined ? (100 - specifiedSum) / omitted : p));
    const total = weights.reduce((s, p) => s + p, 0);
    const scaled = total > 0 ? weights.map((p) => (p * 100) / total) : weights;
    return { weights: scaled, leftover: total < 100 ? 100 - total : 0 };
}

export type MixItem = Readonly<{ color: CssColor; percentage?: number }>;
export type ColorMix = Readonly<{ space?: string; hue?: HueMethod; items: readonly MixItem[] }>;

const finite = (x: Ch): boolean => x === "none" || Number.isFinite(x);

/**
 * css-color-5 §3.3 over a parsed `color-mix()`. Answers the `CssColor` the mix computes to, or
 * `null` when an input is too large for the arithmetic to stay finite — the caller's refusal,
 * never a non-finite colour.
 */
export function resolveColorMix(mix: ColorMix): CssColor | null {
    const space = spaceOf(mix.space ?? "oklab"); //   §3.1: Oklab by default
    const method = mix.hue ?? "shorter";
    const colors = mix.items.map((item) => placeIn(item.color, space));
    const { weights, leftover } = normalizeMixPercentages(mix.items.map((item) => item.percentage));
    const [first, ...rest] = colors;
    if (first === undefined) return null;
    let acc = first;
    let accWeight = weights[0] ?? 0;
    rest.forEach((color, k) => {
        const weight = weights[k + 1] ?? 0;
        const combined = accWeight + weight;
        acc = interpolate(acc, color, combined > 0 ? weight / combined : 0.5, space, method);
        accWeight = combined;
    });
    const alphaMult = 1 - leftover / 100;
    const result = { space, channels: acc.ch, alpha: acc.alpha === "none" ? "none" : acc.alpha * alphaMult } as unknown as CssColor;
    return result.channels.every(finite) && finite(result.alpha) ? result : null;
}
