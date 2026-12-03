/**
 * c60s · FIFTY-THIRD N — the colour-space pages say what the library does.
 *
 * Born red on master 561137225: the catalog titled sRGB "CIE RGB", dated it
 * 1931 and gave it a varying white; Lab's and XYZ's whites were "variable"
 * though value.js fixes them (anchors.ts:180, :369); HWB was dated 1978;
 * Kelvin was created at "Beginning of time"; seven spaces had no guide; the
 * guides wrote hue in turns (`2πh`) where the library keeps degrees
 * (anchors.ts:199-205), credited value.js with Ottosson's analytic gamut
 * mapping it doesn't do (operations.ts:162-189) and with inverting Helland's
 * fit where it searches (anchors.ts:318-330). The roads and the code below
 * did not exist.
 *
 *   1 · facts: the corrected rows hold;
 *   2 · guides: every space has one, and none writes hue in turns or credits
 *       the library with a method it doesn't use;
 *   3 · roads: every space's step-by-step road lands where `convertColor`
 *       lands, and its screen leg on `toRgba8`'s bytes, for a battery of
 *       colours inside and outside sRGB;
 *   4 · code: every value.js block, run as printed, returns what its `// →`
 *       lines say;
 *   5 · the guides' numbers: every figure a guide quotes (a midpoint, a
 *       lightness, a hue angle, a white's coordinates, an axis's sign) is
 *       what value.js computes, and each quote is still in its guide.
 */
import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
    convertColor,
    parseCssColor,
    sampleColorRamp,
    toHex,
    toRgba8,
    type AnyColor,
    type HueInterpolationMethod,
    type SpaceId,
} from "@mkbabb/value.js/color";
import { SPACE_CATALOG } from "../../color-session/space-catalog";
import { resolveColorSpace, type DisplayColorSpace } from "../../color-session/color-model";
import { ROADS, walkRoad } from "../../scenes/about/space-road";
import { formatOut, LIBRARY, partnerFor, spaceBlocks, type Partner } from "../../scenes/about/space-code";

const ROOT = resolve(import.meta.dirname, "../../..");
const SPACES = Object.keys(SPACE_CATALOG) as DisplayColorSpace[];

const BATTERY = [
    "brown",
    "tan",
    "olive",
    "navy",
    "beige",
    "maroon",
    "grey",
    "white",
    "black",
    "oklch(73% 0.185 2)",
    "color(display-p3 1 0 0)",
    "oklch(70% 0.3 145)",
    "lab(50 80 -100)",
    "hsl(200 60% 40%)",
].map((text) => {
    const parsed = parseCssColor(text);
    if (!parsed.ok) throw new Error(`battery colour did not parse: ${text}`);
    return { text, color: parsed.value as AnyColor };
});

const into = (color: AnyColor, space: SpaceId): AnyColor => {
    const out = convertColor(color, space);
    if (!out.ok) throw new Error(`${space}: ${out.error.code}`);
    return out.value as AnyColor;
};
const close = (actual: readonly number[], expected: readonly number[], tolerance: number) =>
    actual.length === expected.length && actual.every((v, i) => Math.abs(v - expected[i]!) <= tolerance * Math.max(1, Math.abs(expected[i]!)));

describe("c60s · 1 · the facts say what value.js does", () => {
    it("sRGB is sRGB: 1996, D65, not CIE RGB of 1931", () => {
        const rgb = SPACE_CATALOG.rgb.info;
        expect(rgb.name).toMatch(/sRGB/);
        expect(rgb.name).not.toMatch(/CIE RGB/);
        expect(rgb.created).toMatch(/^1996/);
        expect(rgb.whitePoint).toBe("D65");
    });
    it("Lab and LCh are D50 (anchors.ts:180); XYZ is D65 (anchors.ts:369)", () => {
        expect(SPACE_CATALOG.lab.info.whitePoint).toMatch(/^D50/);
        expect(SPACE_CATALOG.lch.info.whitePoint).toMatch(/^D50/);
        expect(SPACE_CATALOG.xyz.info.whitePoint).toMatch(/^D65/);
        expect(SPACE_CATALOG["xyz-d50"].info.whitePoint).toBe("D50");
    });
    it("HWB is Smith's 1996 model; HSV makes no claim to perceptual uniformity", () => {
        expect(SPACE_CATALOG.hwb.info.created).toMatch(/^1996/);
        expect(SPACE_CATALOG.hsv.info.definition).not.toMatch(/perceptual uniformity/i);
    });
    it("Kelvin has a date, and its fit is named", () => {
        expect(SPACE_CATALOG.kelvin.info.created).not.toMatch(/beginning of time/i);
        expect(SPACE_CATALOG.kelvin.info.definition).toMatch(/Helland/);
    });
    it("Jzazbz names its four authors, and ICtCp's JND belongs to ΔE ITP", () => {
        expect(SPACE_CATALOG.jzazbz.info.created).toMatch(/Safdar, Cui, Kim and Luo/);
        expect(SPACE_CATALOG.ictcp.info.definition).toMatch(/ΔE ITP/);
    });
    it("every space states its CSS spelling", () => {
        for (const space of SPACES) expect(SPACE_CATALOG[space].info.css, space).not.toBe("");
    });
});

describe("c60s · 2 · every space has a guide, written in degrees", () => {
    const guide = (space: DisplayColorSpace) => resolve(ROOT, "assets/docs", `${space}.md`);
    it("every catalog row carries a guide, and its file exists", () => {
        for (const space of SPACES) {
            expect(SPACE_CATALOG[space].doc, space).not.toBeNull();
            expect(existsSync(guide(space)), `${space}.md`).toBe(true);
        }
    });
    it("no guide writes hue in turns or credits the library with a method it doesn't use", () => {
        for (const space of SPACES) {
            const text = readFileSync(guide(space), "utf8");
            expect(text, `${space}: hue in turns`).not.toMatch(/2\\pi\s*[hH]\b|\{2\\pi\}|H\s*=\s*H\s*\/\s*6|normalized to 0[–-]1|0 to 1 \(representing 0° to 360°\)/);
            expect(text, `${space}: analytic gamut mapping`).not.toMatch(/uses OKLab as the working space for Ottosson's analytical/);
            expect(text, `${space}: inverted fits`).not.toMatch(/Inverts the polynomial/);
            expect(text, `${space}: M1/M2 swap`).not.toMatch(/M_1\^\{-1\} \\begin\{bmatrix\} L/);
        }
    });
});

describe("c60s · 3 · every road lands where convertColor lands", () => {
    it("every offered space has a road", () => {
        for (const space of SPACES) expect(ROADS[space], space).toBeDefined();
    });

    for (const space of SPACES) {
        it(`${space}: the road ends at convertColor's XYZ, the screen leg at toRgba8's bytes`, () => {
            const held = resolveColorSpace(space);
            for (const { text, color } of BATTERY) {
                const inSpace = into(color, held);
                const walk = walkRoad(space, inSpace);
                // Hex starts from whole bytes, as a hex string does.
                const source = space === "hex"
                    ? (parseCssColor(`rgb(${walk.start.values.join(" ")})`) as { ok: true; value: AnyColor }).value
                    : inSpace;
                const xyz = into(source, "xyz").channels as readonly number[];
                const landed = walk.road.length ? walk.road[walk.road.length - 1]! : null;
                if (ROADS[space].toScreen) {
                    // XYZ is the hub: its road is empty and it starts where the others land.
                    if (landed) expect(landed.to, `${space} ${text}: road ends at XYZ`).toBe("XYZ (D65)");
                    const values = (landed ?? walk.start).values;
                    expect(close(values, xyz, 1e-9), `${space} ${text}: ${values} vs ${xyz}`).toBe(true);
                } else {
                    // The sRGB-encoded family goes through encoded sRGB, then on to XYZ.
                    const encoded = walk.road.find((s) => s.to === "sRGB, 0 to 1")!;
                    const rgb = into(source, "rgb").channels as readonly number[];
                    expect(close(encoded.values.map((v) => v * 255), rgb, 1e-9), `${space} ${text}: encoded`).toBe(true);
                    expect(close(landed!.values, xyz, 1e-9), `${space} ${text}: XYZ`).toBe(true);
                }
                if (walk.screen.length) {
                    const bytes = toRgba8(source, { gamut: "clip" });
                    expect(bytes.ok).toBe(true);
                    if (bytes.ok) expect(walk.screen[walk.screen.length - 1]!.values, `${space} ${text}: bytes`).toEqual(bytes.value.slice(0, 3));
                }
            }
        });
    }

    it("a colour outside sRGB is flagged, one inside is not", () => {
        const p3red = BATTERY.find((b) => b.text.startsWith("color(display-p3"))!.color;
        expect(walkRoad("display-p3", into(p3red, "display-p3")).outsideSrgb).toBe(true);
        const brown = BATTERY[0]!.color;
        expect(walkRoad("oklch", into(brown, "oklch")).outsideSrgb).toBe(false);
        expect(walkRoad("rgb", into(brown, "rgb")).outsideSrgb).toBe(false);
    });
});

/**
 * Run a block as printed. The import line is the published subpath's (checked
 * by name); each line followed by `// →` is captured and its value printed
 * with the page's own formatter.
 */
function runBlock(code: string): { actual: string[]; expected: string[]; imports: string[] } {
    const lines = code.split("\n");
    const importLine = lines.find((l) => l.startsWith("import "))!;
    const match = /^import \{ (.+) \} from "@mkbabb\/value\.js\/color";$/.exec(importLine);
    if (!match) throw new Error(`unexpected import: ${importLine}`);
    const imports = match[1]!.split(", ");
    const body: string[] = [];
    const expected: string[] = [];
    const rest = lines.filter((l) => l !== importLine);
    for (let i = 0; i < rest.length; i++) {
        const next = rest[i + 1];
        if (next?.startsWith("// → ")) {
            body.push(`__out.push(${rest[i]!.replace(/;$/, "")});`);
            expected.push(next.slice("// → ".length));
            i++;
        } else body.push(rest[i]!);
    }
    const run = new Function("__lib", "__out", `const { ${imports.join(", ")} } = __lib;\n${body.join("\n")}`);
    const out: unknown[] = [];
    run(LIBRARY, out);
    return { actual: out.map(formatOut), expected, imports };
}

describe("c60s · 4 · every value.js block returns what it prints", async () => {
    const published = await import("@mkbabb/value.js/color");
    const partners: Partner["id"][] = ["white", "black", "opposite", "blue"];
    const hues: HueInterpolationMethod[] = ["shorter", "longer", "increasing", "decreasing"];

    for (const space of SPACES) {
        it(space, () => {
            const held = resolveColorSpace(space);
            BATTERY.forEach(({ text, color }, i) => {
                const inSpace = into(color, held);
                const blocks = spaceBlocks(space, inSpace, SPACE_CATALOG[space].label, partnerFor(partners[i % 4]!, inSpace), hues[i % 4]!);
                expect(blocks.map((b) => b.id)).toEqual(["make", "mix", "css"]);
                for (const block of blocks.filter((b) => b.lang === "javascript")) {
                    const { actual, expected, imports } = runBlock(block.code);
                    for (const name of imports) expect(name in published, `${name} is published`).toBe(true);
                    expect(actual, `${space} ${text} · ${block.id}`).toEqual(expected);
                    expect(expected.length).toBeGreaterThan(0);
                }
                const cssBlock = blocks.find((b) => b.id === "css")!;
                expect(cssBlock.code).toMatch(/background-color: /);
            });
        });
    }
});

describe("c60s · 5 · every number a guide quotes is value.js's", () => {
    const doc = (space: string) => readFileSync(resolve(ROOT, "assets/docs", `${space}.md`), "utf8");
    const color = (text: string) => (parseCssColor(text) as { ok: true; value: AnyColor }).value;
    const channels = (text: string, space: SpaceId) => into(color(text), space).channels as readonly number[];
    const midpoint = (a: string, b: string, space: SpaceId) => {
        const ramp = sampleColorRamp(color(a), color(b), 3, { space });
        if (!ramp.ok) throw new Error(space);
        return ramp.value[1] as AnyColor;
    };
    const hex = (c: AnyColor) => (toHex(c, { gamut: "clip" }) as { ok: true; value: string }).value;
    const bytes = (c: AnyColor) => (toRgba8(c, { gamut: "clip" }) as { ok: true; value: readonly number[] }).value.slice(0, 3);

    it("rgb.md: red to green halves to rgb(128 128 0) encoded, rgb(188 188 0) in linear light; 128 decodes to 22%", () => {
        const text = doc("rgb");
        expect(text).toContain("`rgb(128 128 0)`");
        expect(text).toContain("`rgb(188 188 0)`");
        expect(text).toContain("about 22% of the light");
        expect(bytes(midpoint("rgb(255 0 0)", "rgb(0 255 0)", "rgb"))).toEqual([128, 128, 0]);
        expect(bytes(midpoint("rgb(255 0 0)", "rgb(0 255 0)", "srgb-linear"))).toEqual([188, 188, 0]);
        expect(Math.round(channels("rgb(128 128 128)", "srgb-linear")[0]! * 100)).toBe(22);
    });
    it("srgb-linear.md: linear 0.5 encodes to 0.735, byte 188", () => {
        expect(doc("srgb-linear")).toMatch(/encodes to about 0\.735, or 188/);
        const encoded = channels("color(srgb-linear 0.5 0.5 0.5)", "rgb")[0]! / 255;
        expect(encoded.toFixed(3)).toBe("0.735");
        expect(Math.round(encoded * 255)).toBe(188);
    });
    it("lab.md: blue to white halves to #af89ff in Lab, #74a3ff in Oklab", () => {
        const text = doc("lab");
        expect(text).toContain("`#af89ff`");
        expect(text).toContain("`#74a3ff`");
        expect(hex(midpoint("#0000ff", "white", "lab"))).toBe("#af89ff");
        expect(hex(midpoint("#0000ff", "white", "oklab"))).toBe("#74a3ff");
    });
    it("hsl.md: yellow and blue at L 50% have Oklab lightness 0.968 and 0.452", () => {
        expect(doc("hsl")).toContain("0.968 and 0.452");
        expect(channels("hsl(60 100% 50%)", "oklab")[0]!.toFixed(3)).toBe("0.968");
        expect(channels("hsl(240 100% 50%)", "oklab")[0]!.toFixed(3)).toBe("0.452");
    });
    it("oklch.md: sRGB's red, yellow, green and blue sit near 29°, 110°, 142° and 264°; its chroma tops out near 0.32", () => {
        expect(doc("oklch")).toContain("red sits near 29°, yellow near 110°, green near 142° and blue near 264°");
        const hues = ["red", "yellow", "lime", "blue"].map((c) => Math.round(channels(c, "oklch")[2]!));
        expect(hues).toEqual([29, 110, 142, 264]);
        const top = Math.max(...["red", "lime", "blue", "magenta", "cyan", "yellow"].map((c) => channels(c, "oklch")[1]!));
        expect(top.toFixed(2)).toBe("0.32");
    });
    it("display-p3.md: P3's pure red is rgb(279 -58 -38) in sRGB's terms", () => {
        expect(doc("display-p3")).toContain("`rgb(279 -58 -38)`");
        expect(channels("color(display-p3 1 0 0)", "rgb").map(Math.round)).toEqual([279, -58, -38]);
    });
    it("ictcp.md: a 203 cd/m² white reads an I of about 0.58", () => {
        expect(doc("ictcp")).toContain("an I of about 0.58");
        expect(channels("white", "ictcp")[0]!.toFixed(2)).toBe("0.58");
    });
    it("jzazbz.md: white's Jz is about 0.222, and it sits about 0.0002 off the grey axis", () => {
        const text = doc("jzazbz");
        expect(text).toContain("about 0.222 for a 203 cd/m² white");
        expect(text).toContain("about 0.0002 off");
        const [jz, az, bz] = channels("white", "jzazbz");
        expect(jz!.toFixed(3)).toBe("0.222");
        expect(Math.hypot(az!, bz!).toFixed(4)).toBe("0.0002");
    });
    it("each opponent axis is named from its negative end to its positive one", () => {
        // Lab and Oklab: a from green to red, b from blue to yellow.
        for (const space of ["lab", "oklab"] as const) {
            expect(SPACE_CATALOG[space].info.components).toEqual(["L (Lightness)", "a (green to red)", "b (blue to yellow)"]);
            expect(channels("red", space)[1]).toBeGreaterThan(0);
            expect(channels("lime", space)[1]).toBeLessThan(0);
            expect(channels("yellow", space)[2]).toBeGreaterThan(0);
            expect(channels("blue", space)[2]).toBeLessThan(0);
        }
        expect(SPACE_CATALOG.jzazbz.info.components.slice(1)).toEqual(["az (green to red)", "bz (blue to yellow)"]);
        expect(channels("red", "jzazbz")[1]).toBeGreaterThan(0);
        expect(channels("lime", "jzazbz")[1]).toBeLessThan(0);
        expect(channels("yellow", "jzazbz")[2]).toBeGreaterThan(0);
        expect(channels("blue", "jzazbz")[2]).toBeLessThan(0);
        // ICtCp: Ct from yellow to blue, Cp from green to red.
        expect(SPACE_CATALOG.ictcp.info.components.slice(1)).toEqual(["Ct (yellow to blue)", "Cp (green to red)"]);
        expect(channels("blue", "ictcp")[1]).toBeGreaterThan(0);
        expect(channels("yellow", "ictcp")[1]).toBeLessThan(0);
        expect(channels("red", "ictcp")[2]).toBeGreaterThan(0);
        expect(channels("lime", "ictcp")[2]).toBeLessThan(0);
    });
    it("lch.md and oklch.md: the powerless-hue thresholds are anchors.ts's", () => {
        expect(doc("lch")).toContain("a chroma of 0.0015 or less as none");
        expect(doc("oklch")).toContain("a chroma of 0.000004 or less as none");
        const anchors = readFileSync(resolve(ROOT, "src/color/anchors.ts"), "utf8");
        expect(anchors).toMatch(/case "lch": return channels\[1\]! <= 0\.0015;/);
        expect(anchors).toMatch(/case "oklch": return channels\[1\]! <= 0\.000004;/);
    });
});

describe("c60s · 6 · About spells color the way its title does", () => {
    // The title reads "About the color spaces" and the selector "Select color
    // space"; the page's own words keep that one spelling.
    const words = (value: unknown): string => JSON.stringify(value);
    it("the facts, the guides and the code's sentences say color, never colour", () => {
        for (const space of SPACES) {
            const { info, label } = SPACE_CATALOG[space];
            expect(words({ info, label }), `${space}: facts`).not.toMatch(/colour/i);
            const guide = readFileSync(resolve(ROOT, "assets/docs", `${space}.md`), "utf8").replace(/^<script[\s\S]*?<\/script>\s*/, "");
            expect(guide, `${space}.md`).not.toMatch(/colour/i);
            const held = resolveColorSpace(space);
            const inSpace = into(BATTERY[0]!.color, held);
            for (const block of spaceBlocks(space, inSpace, label, partnerFor("opposite", inSpace), "shorter")) {
                expect(block.lead, `${space} · ${block.id}`).not.toMatch(/colour/i);
                expect(block.code, `${space} · ${block.id}`).not.toMatch(/colour/i);
            }
        }
    });
});
