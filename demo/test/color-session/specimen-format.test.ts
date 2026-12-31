/**
 * The specimen line (the space menu's per-row caption) — owner order
 * 2026-11-09 ("too many digits of signif"; restraint: no number a reader
 * cannot use).
 *
 * The seed is the adjudicated out-of-gamut colour `lab(92% 88.8 20 / 82.7%)`:
 * it leaves sRGB, so the rgb, hsl and hwb rows used to print `color(srgb …)`,
 * `hsl · 340 · 103.2 · 71.88` and a negative blackness. Each now prints the
 * colour as its space can hold it, in that space's own CSS, through the one
 * digit policy, and carries the out-of-gamut mark.
 */
import { describe, expect, it } from "vitest";
import { convertColor, hsv, ictcp, jzazbz, kelvin, lab } from "@mkbabb/value.js/color";
import { parseCssColor } from "@mkbabb/value.js/css";
import {
    SPECIMEN_CHAR_BUDGET,
    formatSpecimen,
} from "../../color-session/specimen-format";
import { PICKER_CHANNELS } from "../../color-session/picker-color";
import type { DisplayColorSpace } from "../../color-session/color-model";

const made = lab(92, 88.8, 20, 0.827);
if (!made.ok) throw new Error("fixture colour failed to construct");
const seed = made.value;

const SPACES = [...Object.keys(PICKER_CHANNELS), "hex"] as DisplayColorSpace[];

describe("the specimen line, every space, the out-of-gamut seed", () => {
    for (const space of SPACES) {
        const specimen = formatSpecimen(seed, space);
        const numerals = specimen.text.match(/-?\d+(?:\.\d+)?/g) ?? [];

        it(`${space}: within the caption budget, no numeral at four or more decimals`, () => {
            expect(specimen.text.length).toBeLessThanOrEqual(SPECIMEN_CHAR_BUDGET);
            for (const numeral of numerals) {
                expect(numeral.split(".")[1]?.length ?? 0, specimen.text).toBeLessThan(4);
            }
            expect(specimen.text).not.toMatch(/outside/i);
        });

        if (specimen.form === "css") {
            it(`${space}: the CSS row round-trips the parser`, () => {
                expect(parseCssColor(specimen.text).ok, specimen.text).toBe(true);
            });
        }
    }

    for (const space of ["rgb", "hsl", "hwb"] as const) {
        it(`${space}: marked, spelled in its own CSS, clipped into its domain`, () => {
            const specimen = formatSpecimen(seed, space);
            expect(specimen.outOfGamut).toBe(true);
            expect(specimen.form).toBe("css");
            expect(specimen.text.startsWith(`${space}(`), specimen.text).toBe(true);
            expect(specimen.text.endsWith("/ 83%)"), specimen.text).toBe(true);
            // no negative channel, no percent past 100
            expect(specimen.text).not.toMatch(/(?:^|\s)-\d/);
            for (const pct of specimen.text.match(/[\d.]+(?=%)/g) ?? []) {
                expect(Number(pct)).toBeLessThanOrEqual(100);
            }
        });
    }

    it("hsl and hwb hold the same colour the rgb row holds (clipped in sRGB, never per channel)", () => {
        const rgbRow = parseCssColor(formatSpecimen(seed, "rgb").text);
        if (!rgbRow.ok) throw new Error("rgb row unparseable");
        for (const space of ["hsl", "hwb"] as const) {
            const row = parseCssColor(formatSpecimen(seed, space).text);
            if (!row.ok) throw new Error(`${space} row unparseable`);
            const back = convertColor(row.value, "rgb");
            if (!back.ok) throw new Error(`${space} row unconvertible`);
            back.value.channels.forEach((channel, index) => {
                const target = rgbRow.value.channels[index];
                if (typeof channel !== "number" || typeof target !== "number") return;
                expect(Math.abs(channel - target), `${space} channel ${index}`).toBeLessThanOrEqual(3);
            });
        }
    });

    it("an in-range hsl row stays CSS, unmarked", () => {
        const inRange = lab(50, 10, 10, 1);
        if (!inRange.ok) throw new Error("fixture colour failed to construct");
        const specimen = formatSpecimen(inRange.value, "hsl");
        expect(specimen.form).toBe("css");
        expect(specimen.outOfGamut).toBe(false);
        expect(parseCssColor(specimen.text).ok).toBe(true);
    });

    // VAL-35: the four rows CSS has no spelling for printed the numbers the
    // space stores (`hsv · 210 · 0.56 · 0.8`, `kelvin · 6500`) beside CSS rows
    // that read in percents and degrees.
    it("the rows CSS cannot spell read in the picker's units", () => {
        const text = (made: { ok: true; value: Parameters<typeof formatSpecimen>[0] } | { ok: false }, space: DisplayColorSpace) => {
            if (!made.ok) throw new Error("fixture colour failed to construct");
            const specimen = formatSpecimen(made.value, space);
            expect(specimen.form).toBe("channels");
            return specimen.text;
        };
        expect(text(hsv(210, 0.5555, 0.8), "hsv")).toBe("hsv · 210deg · 56% · 80%");
        expect(text(hsv(210, 0.5555, 0.8, 0.5), "hsv")).toBe("hsv · 210deg · 56% · 80% / 50%");
        expect(text(kelvin(6500), "kelvin")).toBe("kelvin · 6500K");
        // ICtCp and Jzazbz have no unit: the picker shows their own numbers.
        expect(text(ictcp(0.4213, -0.0031, 0.0177), "ictcp")).toBe("ictcp · 0.421 · -0.003 · 0.018");
        expect(text(jzazbz(0.1613, -0.0031, 0.0177), "jzazbz")).toBe("jzazbz · 0.161 · -0.003 · 0.018");
    });
});
