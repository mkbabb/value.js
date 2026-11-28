/**
 * O60 (glass O-436, the owner's order of 27 Nov): the dark `--shadow-color` is
 * one level deep.
 *
 * WebKit aborts the page on a color-mix whose two arms each hold a color-mix,
 * and glass's hero Blob mixes `--shadow-color` with itself. The site's dark
 * caster was a mix holding a mix (the cartoon tint over a mid-tone mixed from
 * the scheme's ink and paper), so the Blob's mix nested three deep on
 * color.babb.dev in dark. The mid-tone is now written out; this holds the
 * token to one color-mix and the written mid-tone to glass's own dark ink and
 * paper, so a glass retune cannot leave it behind unseen.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const DEMO = resolve(__dirname, "../..");
const GLASS = resolve(DEMO, "../node_modules/@mkbabb/glass-ui");

/** The declaration's value in the stylesheet's top-level `.dark { … }` rule. */
function darkDeclaration(css: string, prop: string): string {
    const open = css.indexOf("\n.dark {");
    expect(open).toBeGreaterThan(-1);
    const body = css.slice(open, css.indexOf("\n}", open));
    const at = body.search(new RegExp(`^\\s*${prop}:`, "m"));
    expect(at).toBeGreaterThan(-1);
    const from = body.indexOf(":", at) + 1;
    return body.slice(from, body.indexOf(";", from)).replace(/\s+/g, " ").trim();
}

const lin = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
function hslToOklab(h: number, s: number, l: number): [number, number, number] {
    const f = (n: number) => {
        const k = (n + h / 30) % 12;
        return l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    };
    const [r, g, b] = [f(0), f(8), f(4)].map(lin) as [number, number, number];
    const L = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
    const M = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
    const S = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
    return [
        0.2104542553 * L + 0.793617785 * M - 0.0040720468 * S,
        1.9779984951 * L - 2.428592205 * M + 0.4505937099 * S,
        0.0259040371 * L + 0.7827717662 * M - 0.808675766 * S,
    ];
}
/** glass's dark-arm token `name: hsl(H S% L%)`. */
function glassDarkHsl(name: string): [number, number, number] {
    const arm = readFileSync(resolve(GLASS, "dist/styles/tokens/dark-arm.css"), "utf8");
    const m = arm.match(new RegExp(`${name}:\\s*hsl\\((\\d+(?:\\.\\d+)?) (\\d+(?:\\.\\d+)?)% (\\d+(?:\\.\\d+)?)%\\)`));
    expect(m, `glass dark ${name}`).not.toBeNull();
    return [Number(m![1]), Number(m![2]) / 100, Number(m![3]) / 100];
}

describe("O60: the dark cartoon caster is one color-mix deep", () => {
    const value = darkDeclaration(readFileSync(resolve(DEMO, "styles/foundation.css"), "utf8"), "--shadow-color");

    it("holds one color-mix, whose arms are a colour and the written mid-tone", () => {
        expect(value.match(/color-mix\(/g) ?? []).toHaveLength(1);
        expect(value).toMatch(
            /^color-mix\( ?in oklab, var\(--saved-bg, var\(--accent-live\)\) 20%, oklab\([\d.\s-]+\) ?\)$/,
        );
    });

    it("the mid-tone is glass's dark ink at 34% into its dark paper, mixed in oklab", () => {
        const written = value.match(/oklab\(([\d.-]+) ([\d.-]+) ([\d.-]+)\)/)!.slice(1).map(Number);
        // glass's dark paper is its --neutral-0 (`--background: var(--neutral-0)`)
        const ink = hslToOklab(...glassDarkHsl("--foreground"));
        const paper = hslToOklab(...glassDarkHsl("--neutral-0"));
        const mixed = ink.map((v, i) => 0.34 * v + 0.66 * paper[i]!);
        written.forEach((v, i) => expect(v).toBeCloseTo(mixed[i]!, 3));
    });
});
