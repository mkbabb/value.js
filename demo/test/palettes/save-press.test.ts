/**
 * Save answers the press first. The new card, the emptied editor and the
 * dock's scene used to be built in the press itself (600 ms on a phone); they
 * land in the task after the press has painted, once per press, with the
 * colours the press saw, and an editor that leaves in between still saves.
 */
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { mount } from "@vue/test-utils";
import { computed } from "vue";
import CurrentPaletteEditor from "../../palettes/browser/card/CurrentPaletteEditor.vue";
import { SAFE_ACCENT_KEY } from "../../color-session/keys";

let painted: (() => void)[] = [];
vi.mock("../../shell/afterPaint", () => ({ afterPaint: (run: () => void) => painted.push(run) }));
beforeEach(() => (painted = []));
afterEach(() => (document.body.innerHTML = ""));

const editor = () =>
    mount(CurrentPaletteEditor, {
        props: { savedColorStrings: ["red", "blue"], cssColorOpaque: "red", savedPaletteCount: 0, savedPalettes: [] },
        global: {
            provide: { [SAFE_ACCENT_KEY as symbol]: computed(() => "red") },
            stubs: { SwatchHoverMenu: true, WatercolorDot: true, ApiStatusChip: true, ActionFeedback: true },
        },
    });

it("lands after the press has painted, once, with the press's colours", async () => {
    const w = editor();
    const save = w.get('[aria-label="Save palette"]');
    await save.trigger("click");
    await save.trigger("click");
    expect(w.emitted("saved")).toBeUndefined();
    await w.setProps({ savedColorStrings: ["red", "blue", "green"] });
    painted.forEach((run) => run());
    expect(w.emitted("saved")).toEqual([["Palette 1", [{ css: "red", position: 0 }, { css: "blue", position: 1 }]]]);
    expect(w.emitted("clearCurrent")).toHaveLength(1);
    w.unmount();
});

it("an editor that leaves before the paint saves on its way out", async () => {
    const w = editor();
    await w.get('[aria-label="Save palette"]').trigger("click");
    w.unmount();
    expect(w.emitted("saved")).toHaveLength(1);
    painted.forEach((run) => run());
    expect(w.emitted("saved")).toHaveLength(1);
});
