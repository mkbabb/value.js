/**
 * The picker keeps its place while About is still on its way.
 *
 * On a phone, Gradient -> Home (and Generate -> Home) pressed before About's
 * chunk was in moved the picker 352 px down and back up (CLS 0.333): for that
 * while the row read as "the picker beside Palettes", whose order is the
 * companion first.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { effectScope, ref } from "vue";
import { useRowCompanion } from "../../shell/useRowCompanion";

type Shown = { stage?: string; inspector?: string };

/** The rule in shell.css, and whether it puts the picker after its companion. */
const css = readFileSync(path.resolve(import.meta.dirname, "../../styles/shell.css"), "utf8");
const RULE = css.match(/(\.pane-container[^{};]*?)\s+> \.pane-wrapper--stage\[data-shown="color-picker"\] \{\s+order: 1;/)![1]!;

function row(stage: string, inspector: string) {
    const shown = ref<Shown>({ stage, inspector });
    const routed = ref<string | undefined>(inspector);
    const companion = effectScope().run(() => useRowCompanion(() => shown.value, () => routed.value))!;
    const pickerLast = () => {
        const host = document.createElement("div");
        const attr = companion.value === undefined ? "" : ` data-companion-shown="${companion.value}"`;
        host.innerHTML = `<div class="pane-container"${attr}><div class="pane-wrapper--stage" data-shown="${shown.value.stage}"></div><div class="pane-wrapper--inspector" data-shown="${shown.value.inspector}"></div></div>`;
        return host.querySelector(`${RULE} > .pane-wrapper--stage[data-shown="color-picker"]`) !== null;
    };
    return { shown, routed, pickerLast };
}

describe("one track · the row's order across a page change", () => {
    for (const from of ["gradient", "generate", "browse", "extract"]) {
        it(`${from} -> Home: the picker comes first from its commit, before About is in and after`, () => {
            const { shown, routed, pickerLast } = row(from, "palettes");
            routed.value = "about";
            shown.value.stage = "color-picker";
            expect(pickerLast()).toBe(false);
            shown.value.inspector = "about";
            expect(pickerLast()).toBe(false);
        });
    }

    it("Home -> Mix and Mix -> Home: the order turns at the companion's commit, never at the press", () => {
        const { shown, routed, pickerLast } = row("color-picker", "about");
        expect(pickerLast()).toBe(false);
        routed.value = "mix";
        expect(pickerLast()).toBe(false);
        shown.value.inspector = "mix";
        expect(pickerLast()).toBe(true);
        routed.value = "about";
        expect(pickerLast()).toBe(true);
        shown.value.inspector = "about";
        expect(pickerLast()).toBe(false);
    });

    it("Gradient -> Mix: the subject comes first from the picker's commit", () => {
        const { shown, routed, pickerLast } = row("gradient", "palettes");
        routed.value = "mix";
        shown.value.stage = "color-picker";
        expect(pickerLast()).toBe(true);
        shown.value.inspector = "mix";
        expect(pickerLast()).toBe(true);
    });

    it("a companion that left with its scene comes back on its route's order", () => {
        const { shown, routed, pickerLast } = row("color-picker", "blob");
        expect(pickerLast()).toBe(true);
        routed.value = undefined;
        shown.value.stage = "atmosphere";
        delete shown.value.inspector;
        routed.value = "about";
        shown.value.stage = "color-picker";
        expect(pickerLast()).toBe(false);
    });
});
