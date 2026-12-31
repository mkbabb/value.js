/**
 * `mixColors` in OKLab, fed OKLCh colours, as a consumer that blends OKLCh
 * stops reads it.
 *
 * Before 4.0 the N-colour mix mis-scaled OKLCh inputs (L on 0–100, a/b near 6)
 * and serialized an `oklab()` string a browser clamped to saturated red, so
 * consumers kept their own OKLab → sRGB matrix. These cases hold the three
 * facts that let them drop it:
 *
 *   1 · the mix is OKLab on the unit scale, the straight line between the two
 *       inputs' a/b, and its CSS text reads back as the same colour;
 *   2 · its bytes are the canonical OKLab → sRGB conversion (Ottosson's
 *       matrices, clipped per channel);
 *   3 · it is not gamut-mapped, as `color-mix()` is not: two sRGB colours can
 *       mix to a colour outside sRGB, and `mapColorToGamut` brings that mix
 *       into sRGB holding its lightness and hue.
 */
import { describe, expect, it } from "vitest";
import {
    convertColor,
    mapColorToGamut,
    mixColors,
    oklch,
    parseCssColor,
    rgb,
    serializeCssColor,
    toRgba8,
    type AnyColor,
    type Color,
} from "@mkbabb/value.js/color";

const PROGRESS = [0, 0.25, 0.5, 0.75, 1];

function parsed(css: string): AnyColor {
    const color = parseCssColor(css);
    if (!color.ok) throw new Error(`${css}: ${JSON.stringify(color)}`);
    return color.value;
}

function mixed(from: AnyColor, to: AnyColor, progress: number): Color<"oklab"> {
    const mix = mixColors(from, to, progress, { space: "oklab" });
    if (!mix.ok) throw new Error(mix.error.code);
    return mix.value;
}

function bytes(color: AnyColor): readonly number[] {
    const encoded = toRgba8(color, { gamut: "clip" });
    if (!encoded.ok) throw new Error(encoded.error.code);
    return encoded.value;
}

function channels<S extends "rgb" | "oklch">(color: AnyColor, space: S): number[] {
    const converted = convertColor(color, space);
    if (!converted.ok) throw new Error(converted.error.code);
    return converted.value.channels.map((channel) => (channel === "none" ? 0 : channel));
}

/** OKLCh as written, to rectangular OKLab: `[L, C cos h, C sin h]`. */
function rect(css: string): [number, number, number] {
    const color = parsed(css);
    if (color.space !== "oklch") throw new Error(`${css} is not oklch`);
    const [L, C, h] = color.channels;
    const radians = (((h === "none" ? 0 : h) as number) * Math.PI) / 180;
    return [L as number, (C as number) * Math.cos(radians), (C as number) * Math.sin(radians)];
}

/**
 * Björn Ottosson's OKLab → linear sRGB matrices, the sRGB transfer, and a
 * per-channel clip to bytes: the conversion browsers apply to `oklab()`.
 */
function canonicalBytes([L, a, b]: readonly number[]): number[] {
    const l = (L! + 0.3963377774 * a! + 0.2158037573 * b!) ** 3;
    const m = (L! - 0.1055613458 * a! - 0.0638541728 * b!) ** 3;
    const s = (L! - 0.0894841775 * a! - 1.291485548 * b!) ** 3;
    const encode = (x: number) => {
        const c = x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055;
        return Math.round(Math.min(1, Math.max(0, c)) * 255);
    };
    return [
        encode(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
        encode(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
        encode(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s),
    ];
}

function seeded(seed: number): () => number {
    let state = seed;
    return () => (state = (state * 1103515245 + 12345) % 2147483648) / 2147483648;
}

describe("mixColors in OKLab from OKLCh colours", () => {
    const pairs: readonly (readonly [string, string])[] = [
        ["oklch(0.62 0.17 28)", "oklch(0.55 0.13 245)"], // diverging red to blue
        ["oklch(0.95 0.03 230)", "oklch(0.45 0.12 250)"], // sequential pale to deep blue
        ["oklch(62% 0.17 28deg)", "oklch(0.72 0.16 50)"], // percent and unit spellings
        ["oklch(0.9 0 none)", "oklch(0.5 0.1 250)"], // an achromatic stop
    ];

    it("answers OKLab on the unit scale, and its CSS text reads back as the same colour", () => {
        for (const [from, to] of pairs) {
            const [La, aa, ba] = rect(from);
            const [Lb, ab, bb] = rect(to);
            for (const t of PROGRESS) {
                const mix = mixed(parsed(from), parsed(to), t);
                const label = `${from} → ${to} at ${t}`;
                expect(mix.space, label).toBe("oklab");
                const [L, a, b] = mix.channels as readonly number[];
                expect(L, label).toBeCloseTo(La * (1 - t) + Lb * t, 12);
                expect(a, label).toBeCloseTo(aa * (1 - t) + ab * t, 12);
                expect(b, label).toBeCloseTo(ba * (1 - t) + bb * t, 12);

                const text = serializeCssColor(mix);
                expect(text.ok, label).toBe(true);
                if (!text.ok) continue;
                expect(text.value, label).toMatch(/^oklab\(/);
                expect(bytes(parsed(text.value)), `${label}: ${text.value}`).toEqual(bytes(mix));
            }
        }
    });

    it("paints the bytes of the canonical OKLab → sRGB conversion", () => {
        const random = seeded(7);
        for (let i = 0; i < 2000; i++) {
            const from = oklch(random(), random() * 0.37, random() * 360);
            const to = oklch(random(), random() * 0.37, random() * 360);
            if (!from.ok || !to.ok) throw new Error("invalid corpus colour");
            for (let k = 0; k <= 8; k++) {
                const mix = mixed(from.value, to.value, k / 8);
                expect(bytes(mix).slice(0, 3), `${JSON.stringify(mix.channels)}`).toEqual(
                    canonicalBytes(mix.channels as readonly number[]),
                );
            }
        }
    });

    it("is not gamut-mapped, and mapColorToGamut brings it into sRGB holding lightness and hue", () => {
        // Lime and blue are both sRGB; their OKLab middle is a cyan outside it.
        const middle = mixed(parsed("lime"), parsed("blue"), 0.5);
        expect(channels(middle, "rgb")[0]).toBeLessThan(-80);

        // Every byte corner pair, then a seeded corpus of sRGB pairs.
        const corners = [0, 255].flatMap((r) => [0, 255].flatMap((g) => [0, 255].map((b) => [r, g, b])));
        const random = seeded(13);
        const sources = [
            ...corners.flatMap((from) => corners.map((to) => [from, to] as const)),
            ...Array.from({ length: 600 }, () => [
                [random() * 255, random() * 255, random() * 255],
                [random() * 255, random() * 255, random() * 255],
            ] as const),
        ];
        let outside = 0;
        for (const [rgbFrom, rgbTo] of sources) {
            const from = rgb(rgbFrom[0]!, rgbFrom[1]!, rgbFrom[2]!);
            const to = rgb(rgbTo[0]!, rgbTo[1]!, rgbTo[2]!);
            if (!from.ok || !to.ok) throw new Error("invalid corpus colour");
            const oklchFrom = convertColor(from.value, "oklch");
            const oklchTo = convertColor(to.value, "oklch");
            if (!oklchFrom.ok || !oklchTo.ok) throw new Error("unconvertible corpus colour");
            for (let k = 0; k <= 16; k++) {
                const mix = mixed(oklchFrom.value, oklchTo.value, k / 16);
                const label = `rgb(${rgbFrom.join(" ")}) → rgb(${rgbTo.join(" ")}) at ${k / 16}`;
                if (channels(mix, "rgb").some((c) => c < 0 || c > 255)) outside++;

                const mapped = mapColorToGamut(mix, "srgb");
                expect(mapped.ok, label).toBe(true);
                if (!mapped.ok) continue;
                expect(mapped.value.space, label).toBe("oklab");
                // Inside sRGB up to the float noise of the conversions
                // (10⁻⁹ of one byte step).
                for (const c of channels(mapped.value, "rgb")) {
                    expect(c, label).toBeGreaterThanOrEqual(-1e-9);
                    expect(c, label).toBeLessThanOrEqual(255 + 1e-9);
                }
                const [L, C, h] = channels(mix, "oklch");
                const [mappedL, mappedC, mappedH] = channels(mapped.value, "oklch");
                expect(mappedL, label).toBeCloseTo(Math.min(1, Math.max(0, L!)), 12);
                expect(mappedC, label).toBeLessThanOrEqual(C! + 1e-12);
                if (mappedC! > 1e-4) {
                    const turn = Math.abs(mappedH! - h!) % 360;
                    expect(Math.min(turn, 360 - turn), label).toBeLessThan(1e-6);
                }
            }
        }
        // The corpus does reach outside sRGB, so the mapping above was exercised.
        expect(outside).toBeGreaterThan(100);
    });
});
