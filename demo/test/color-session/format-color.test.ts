/**
 * X.W7.f — G16, the display formatting facility (W7.md §6 G16; fold S-16).
 *
 * One exact-string case per register per channel class. The falsifier: change
 * any per-channel decimal in `CHANNEL_DECIMALS` / `INTERCHANGE_DECIMALS` and an
 * exact string below fails. The import census closes the gate's second half:
 * all 29 OM-14 raw-12dp sites (17 text + 11 ARIA + 1 model write-back) read
 * through the module, and the 3 dead precision APIs are deleted (X.W7.f2).
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
    displayP3,
    hsl,
    ictcp,
    kelvin,
    lab,
    lch,
    oklab,
    oklch,
    rgb,
    xyz,
    type AnyColor,
} from "@mkbabb/value.js/color";
import {
    CHANNEL_DECIMALS,
    LCH_C_COMPACT_RULING,
    formatChannel,
    formatColor,
    formatCssCaption,
    formatExact,
} from "../../color-session/format-color";
import { canonicalColor } from "../../palettes/export/canonical";
import {
    PICKER_CHANNELS,
    convertPickerColor,
    pickerColorToHex,
    serializePickerColor,
} from "../../color-session/picker-color";
import { composeTitle } from "../../app/router/useDocumentTitle";

function color(result: { ok: true; value: AnyColor } | { ok: false }): AnyColor {
    if (!result.ok) throw new Error("fixture colour failed to construct");
    return result.value;
}

/** One fixture per channel class, every channel off its register's grid. */
const FIXTURE = {
    rgb8: color(rgb(154.029889788152, 30.5, 30.4999, 0.8266)),
    hueAndFractionPercent: color(hsl(210.4, 0.5555, 0.4321)),
    lab: color(lab(62.3456, -20.1234, 30.9876)),
    lch: color(lch(62.3456, 45.678, 123.456)),
    oklab: color(oklab(0.62345, -0.123456, 0.0876543)),
    oklch: color(oklch(0.62345, 0.123456, 210.4567, 0.5)),
    xyz: color(xyz(0.2345, 0.3456, 0.4567)),
    unitEncoding: color(displayP3(0.123456, 0.654321, 0.5)),
    opponent: color(ictcp(0.4213, -0.0031, 0.0177)),
    kelvin: color(kelvin(6500.4)),
};

const CASES: readonly (readonly [keyof typeof FIXTURE, string, string, string])[] = [
    //  class                    compact                                  caption (the same table, the colour's own space)  interchange (W51 counts)
    ["rgb8", "rgb(154 31 30 / 83%)", "rgb(154 31 30 / 83%)", "oklch(44.872% 0.15941 26.528deg / 82.66%)"],
    ["hueAndFractionPercent", "hsl(210deg 56% 43%)", "hsl(210deg 56% 43%)", "oklch(52.659% 0.116336 251.499deg)"],
    ["lab", "lab(62.3% -20.1 31)", "lab(62.3% -20.1 31)", "oklch(66.636% 0.09876 129.286deg)"],
    ["lch", "lch(62% 46 123deg)", "lch(62% 46 123deg)", "oklch(66.443% 0.121064 130.576deg)"],
    ["oklab", "oklab(62.3% -0.123 0.088)", "oklab(62.3% -0.123 0.088)", "oklch(62.345% 0.151409 144.625deg)"],
    ["oklch", "oklch(62.3% 0.123 210deg / 50%)", "oklch(62.3% 0.123 210deg / 50%)", "oklch(62.345% 0.123456 210.457deg / 50%)"],
    ["xyz", "color(xyz 0.234 0.346 0.457)", "color(xyz 0.234 0.346 0.457)", "oklch(68.787% 0.117486 192.838deg)"],
    ["unitEncoding", "color(display-p3 0.123 0.654 0.5)", "color(display-p3 0.123 0.654 0.5)", "oklch(63.939% 0.162518 170.128deg)"],
    ["opponent", "oklch(58.8% 0.02 26deg)", "ictcp · 0.421 · -0.003 · 0.018", "oklch(58.776% 0.020037 25.505deg)"],
    ["kelvin", "oklch(99.7% 0.005 97deg)", "kelvin · 6500", "oklch(99.692% 0.00543 96.549deg)"],
];

describe("G16 — the four registers, exact strings per channel class", () => {
    for (const [name, compact, caption, interchange] of CASES) {
        it(`${name}: compact`, () => expect(formatColor(FIXTURE[name], "compact")).toBe(compact));
        it(`${name}: caption`, () => expect(formatColor(FIXTURE[name], "caption")).toBe(caption));
        it(`${name}: interchange`, () => expect(formatColor(FIXTURE[name], "interchange")).toBe(interchange));
    }

    it("exact: the W51 authority itself, untouched (not a wrapper)", () => {
        expect(formatExact).toBe(canonicalColor);
        expect(formatExact({ name: null, l: 62345, c: 123456, h: 210457, a: 500000 })).toBe(
            "oklch(62.345% 0.123456 210.457 / 0.500000)",
        );
    });
});

describe("G16 — the per-channel table", () => {
    it("covers every picker channel of every space (total)", () => {
        for (const [space, metas] of Object.entries(PICKER_CHANNELS)) {
            const row: Record<string, unknown> = CHANNEL_DECIMALS[space as keyof typeof CHANNEL_DECIMALS];
            expect(Object.keys(row).sort(), space).toEqual(metas.map((m) => m.key).sort());
        }
    });

    it("the lch C compact cell is an OWNER-RULING marker, not a number", () => {
        expect(CHANNEL_DECIMALS.lch.c).toBe(LCH_C_COMPACT_RULING);
        expect(typeof CHANNEL_DECIMALS.lch.c).toBe("object");
        expect(LCH_C_COMPACT_RULING.ruling).toMatch(/OWNER-RULING/);
        // total: the shipped per-space value (readoutDecimals("lch") = 0) until ruled
        expect(formatChannel("lch", "c", 45.678)).toBe("46");
    });

    it("formatChannel — compact, display units, unit suffix, no negative zero", () => {
        expect(formatChannel("oklch", "l", 0.62345)).toBe("62.3%");
        expect(formatChannel("oklch", "c", 0.123456)).toBe("0.123");
        expect(formatChannel("oklch", "h", 210.46)).toBe("210deg");
        expect(formatChannel("hsl", "s", 0.5555)).toBe("56%");
        expect(formatChannel("rgb", "r", 154.029889788152)).toBe("154");
        expect(formatChannel("lab", "a", -0.04)).toBe("0");
        expect(formatChannel("kelvin", "kelvin", 6500.4)).toBe("6500K");
    });
});

describe("G16 — stored CSS strings in the caption register", () => {
    it("a 12-decimal library spelling reads at the one digit policy", () => {
        expect(formatCssCaption("rgb(154.029889788152 30.5 30.4999)")).toBe("rgb(154 31 30)");
        expect(formatCssCaption("oklch(0.623456789012 0.123456789012 210.456789012345)")).toBe(
            "oklch(62.3% 0.123 210deg)",
        );
    });
    it("a hex literal keeps its hex spelling", () => {
        expect(formatCssCaption("#ff8800")).toBe("#ff8800");
    });
    it("a string the parser rejects is its own caption (validation is X-W9's)", () => {
        expect(formatCssCaption("not a color")).toBe("not a color");
    });
});

describe("G16 — import census: the 29 OM-14 sites read through the facility", () => {
    const root = path.resolve(import.meta.dirname, "../..");
    const read = (file: string) => readFileSync(path.join(root, file), "utf8");
    const FACILITY_IMPORT = /from "(?:\.\.\/)*(?:\.\/)?(?:[\w-]+\/)*format-color"/;

    const CI = "shell/dock/ColorInput.vue";
    const CPE = "palettes/browser/card/CurrentPaletteEditor.vue";
    const PCS = "palettes/inspector/PaletteCardSwatches.vue";
    const SHM = "shared/ui/SwatchHoverMenu.vue";
    const MRD = "workbenches/mix/MixResultDisplay.vue";
    const MSS = "workbenches/mix/MixSourceSelector.vue";
    const PCSTRIP = "shared/ui/PaletteColorStrip.vue";
    const ANP = "palettes/admin/panels/AdminNamesPanel.vue";

    /** [OM-14 id, file under demo/, the routed expression at the site, occurrences]. */
    const SITES: readonly (readonly [string, string, string, number])[] = [
        // §2.A — visible text (16 since UIA-V-12; A2 is the 4dp INCONSIST row, not a raw-12 site)
        ["A1", "shared/ui/ColorSpaceSelector.vue", "formatSpecimen(color, entry.id)", 1],
        ["A3", CI, '{{ formatColor(currentPhysicalColor, "caption") }}', 1],
        // X.W12U.s1 (UIA-V-12): the propose-success write is retired — it put the
        // colour string into the name field (the defect); three repaint sites remain.
        // O60 E: the field is a native text field, so the caption is its value.
        ["A4-A6·A8", CI, ".value.value = formatCssCaption(formattedCurrentColor.value)", 3],
        // X.W12U.p (6b04d6da): the unfocused repaint is coalesced to one frame
        // and written in place on the text node; the caption still reads
        // through format-color, now at the frame callback's one expression.
        ["A7", CI, "const text = formatCssCaption(formattedCurrentColor.value)", 1],
        ["A9", CI, "{{ formatCssCaption(currentColorMeta.css) }}", 1],
        // color-40 O-3 (his FORTIETH order): Extract's dominant line (A10, A11)
        // is gone; the weighted strip's bands name their share and value.
        ["A10s", PCSTRIP, "${formatCssCaption(color.css)}", 1],
        ["A12", "workbenches/extract/ImageEyedropper/ImageEyedropper.vue", "formattedColor ? formatCssCaption(formattedColor)", 1],
        ["A14", MRD, "{{ formatCssCaption(result.css) }}", 1],
        ["A15", MRD, ':title="formatCssCaption(color)"', 1], // V-D3 · PCS-10: the swatch slot hands the css itself
        ["A16", MSS, ":title=\"`${formatCssCaption(sc.css)} (${sc.source})`\"", 1],
        ["A17·A18", ANP, "{{ formatCssCaption(item.css) }}", 2],
        // §2.B — ARIA (10; B9 retired at X.W12.u1)
        ["B1", "palettes/browser/card/AddColorSlot.vue", "`Add current color ${formatCssCaption(cssColorOpaque)} to palette`", 1],
        ["B2", CPE, "`Edit color ${formatCssCaption(color)}`", 1],
        ["B3", CPE, "`Copy color ${formatCssCaption(color)}`", 1],
        ["B4", CPE, "`Remove color ${formatCssCaption(color)} from palette`", 1],
        ["B5", PCS, "`Add ${formatCssCaption(color.css)} to current palette`", 1],
        ["B6", PCS, "`Edit color ${formatCssCaption(color.css)}`", 1],
        ["B7", PCS, "`Copy color ${formatCssCaption(color.css)}`", 1],
        // X.W12.u1 (UIA-V-25): the touch/hover fork is one glass Popover, so the
        // swatch trigger — and its name — renders once (B9 retired with the fork).
        ["B8", SHM, "`Color swatch ${formatCssCaption(color)}`", 1],
        ["B10", "workbenches/generate/GenerateControls.vue", "`Copy ${formatCssCaption(css)}`", 2], // O16: the swatch and its hover card's Copy
        // O16 (owner [66]): the generated swatch's hover card — its value, and Use.
        ["B10b", "workbenches/generate/GenerateControls.vue", "`Use ${formatCssCaption(css)} as the current colour`", 1],
        ["A10g", "workbenches/generate/GenerateControls.vue", "{{ formatCssCaption(css) }}", 1],
        ["B11", MSS, "`Add color ${formatCssCaption(color.css)} from ${palette.name}`", 1],
        // §5 — the model write-back (1)
        ["WB", "picker/ColorPicker.vue", "const text = formatCssCaption(formattedCurrentColor.value)", 1],
    ];

    it("the census is the OM-14 denominator: 15 text + 12 ARIA + 1 write-back = 28 (UIA-V-12 and the 2026-11-09 add tooltip retired two text sites; O16's Generate hover card added one text and two ARIA; color-40 O-3 retired Extract's two dominant sites for the strip's one)", () => {
        expect(SITES.reduce((n, [, , , count]) => n + count, 0)).toBe(28);
    });
    for (const [id, file, expression, count] of SITES) {
        it(`${id} · ${file} reads through format-color`, () => {
            const bytes = read(file);
            expect(bytes).toMatch(FACILITY_IMPORT);
            expect(bytes).not.toMatch(/from "\.\/specimen-format"/);
            expect(bytes.split(expression).length - 1).toBe(count);
        });
    }
    it("no raw colour string is interpolated into a title or aria-label at a censused file", () => {
        for (const file of new Set(SITES.map(([, f]) => f))) {
            const bytes = read(file);
            expect(bytes, file).not.toMatch(/:(?:title|aria-label)="[^"]*\$\{(?:sc\.css|color\.css|color|css|cssColorOpaque)\}/);
            expect(bytes, file).not.toMatch(/:title="(?:sc|color)\.css"/);
        }
    });
});

describe("G16 — the three dead precision APIs are deleted (OM-14 §3.14)", () => {
    const root = path.resolve(import.meta.dirname, "../..");
    const read = (file: string) => readFileSync(path.join(root, file), "utf8");
    it("toCSSColorString(_digits) is gone from color-model.ts", () => {
        expect(read("color-session/color-model.ts")).not.toMatch(/toCSSColorString/);
    });
    it("the two DIGITS constants are gone", () => {
        expect(read("color-session/useColorPipeline.ts")).not.toMatch(/\bDIGITS\b/);
        expect(read("color-session/useSliderGradients.ts")).not.toMatch(/\bDIGITS\b/);
    });
});

describe("G17 — the compact-count sites read through the facility", () => {
    const root = path.resolve(import.meta.dirname, "../..");
    for (const site of [
        "palettes/inspector/PaletteCardMeta.vue",
        "shared/ui/PaletteSpecimen.vue",
    ]) {
        it(`${site} reads formatCount through format-color`, () => {
            const bytes = readFileSync(path.join(root, site), "utf8");
            expect(bytes).toMatch(/import \{[^}]*\bformatCount\b[^}]*\} from "(?:\.\.\/)+color-session\/format-color"/);
        });
    }
});

/**
 * O-1109 title — the owner read `oklch(49.72025568…` beside the favicon. The tab
 * title takes the colour off the address, which carries the round-trip spelling
 * (twelve decimals); the title is a caption, so it reads through the caption
 * register like every other place a colour is read as text.
 *
 * The sweep: seeded colours, every picker space plus hex, spelled the way the
 * address spells them, then titled. No numeral in a title may carry more than
 * the caption policy's four significant digits, and none carries four or more
 * decimals (the restraint precept's check).
 */
describe("O-1109 — the document title reads the colour in the caption register", () => {
    const significant = (numeral: string): number =>
        numeral.replace(/^[-+]/, "").replace(".", "").replace(/^0+/, "").length;
    let seed = 0x1109;
    const next = (): number => {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        return seed / 2 ** 32;
    };

    it("a colour sweep over every space titles at four significant digits", () => {
        const spaces = Object.keys(PICKER_CHANNELS) as (keyof typeof PICKER_CHANNELS)[];
        let titled = 0;
        for (let i = 0; i < 24; i++) {
            const source = color(oklch(0.2 + next() * 0.7, next() * 0.3, next() * 360, next() < 0.5 ? 1 : next()));
            for (const space of spaces) {
                const address = serializePickerColor(convertPickerColor(source, space));
                const title = composeTitle("picker", address);
                for (const numeral of title.match(/-?\d+(?:\.\d+)?/g) ?? []) {
                    expect(significant(numeral), `${space}: ${title}`).toBeLessThanOrEqual(4);
                    expect(numeral.split(".")[1]?.length ?? 0, `${space}: ${title}`).toBeLessThan(4);
                }
                expect(title).toBe(`${formatCssCaption(address)} — Color Picker`);
                titled++;
            }
            const hex = pickerColorToHex(source);
            expect(composeTitle("picker", hex)).toBe(`${hex} — Color Picker`);
        }
        expect(titled).toBe(24 * spaces.length);
    });

    it("the owner's frame: the full-precision oklch reads short", () => {
        expect(
            composeTitle("picker", "oklch(49.720255681234% 0.203398722211 7.712345678901deg)"),
        ).toBe("oklch(49.7% 0.203 8deg) — Color Picker");
    });

    it("an address the parser rejects names no colour: the title is the app's", () => {
        expect(composeTitle("picker", "banana")).toBe("Color Picker");
        expect(composeTitle("picker", "notacolour(1 2 3")).toBe("Color Picker");
        expect(composeTitle("gradient", "banana")).toBe("Gradient — Color Picker");
    });

    it("a named colour keeps its name; a pane title keeps its pane", () => {
        expect(composeTitle("picker", "tomato")).toBe("tomato — Color Picker");
        expect(formatCssCaption("tomato")).toBe("tomato");
        expect(composeTitle("gradient", "oklch(0.623456789012 0.123456789012 210.456789012345)")).toContain(
            "oklch(62.3% 0.123 210deg) · ",
        );
    });
});
