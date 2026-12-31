/**
 * The swatch row stands still while the picker's colour moves.
 *
 * The row is a <TransitionGroup>, and Vue measures every child of one, twice,
 * each time the group renders, to look for moves. The group's own slot read
 * the live colour (the add slot), and the list it was given was a new array on
 * every colour step, so a drag measured and restyled the row on every step for
 * moves that never came: 248 forced reads over 61 steps on a traced drag.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mount } from "@vue/test-utils";
import { defineComponent, h, nextTick, provide, shallowRef } from "vue";
import { createDefaultColorModel, type ColorModel } from "../../color-session/color-model";
import { COLOR_MODEL_KEY, CSS_COLOR_KEY, EDIT_TARGET_KEY, SAFE_ACCENT_KEY } from "../../color-session/keys";
import { useColorPipeline } from "../../color-session/useColorPipeline";
import { CURRENT_PALETTE_ID } from "../../palettes/constants";
import CurrentPaletteEditor from "../../palettes/browser/card/CurrentPaletteEditor.vue";

const SAVED = ["oklch(0.7 0.15 30)", "oklch(0.6 0.12 200)", "oklch(0.8 0.1 120)"];

let reads = 0;
beforeEach(() => {
    vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
    const real = Element.prototype.getBoundingClientRect;
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
        if (this.closest(".swatch-row") !== null) reads++;
        return real.call(this);
    });
});
afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
});

function editor(saved: string[], editing?: number) {
    const model = shallowRef<ColorModel>(createDefaultColorModel());
    let pipeline!: ReturnType<typeof useColorPipeline>;
    const added: string[] = [];
    const Host = defineComponent({
        setup() {
            pipeline = useColorPipeline(model);
            provide(COLOR_MODEL_KEY, pipeline);
            provide(CSS_COLOR_KEY, pipeline.cssColorOpaque);
            provide(SAFE_ACCENT_KEY, pipeline.cssColorOpaque);
            provide(
                EDIT_TARGET_KEY,
                shallowRef(
                    editing === undefined
                        ? null
                        : { paletteId: CURRENT_PALETTE_ID, colorIndex: editing, originalCss: saved[editing]! },
                ),
            );
            return () =>
                h(CurrentPaletteEditor, {
                    savedColorStrings: pipeline.savedColorStrings.value,
                    savedPaletteCount: 0,
                    savedPalettes: [],
                    onAddColor: (css: string) => added.push(css),
                });
        },
    });
    const wrapper = mount(Host, { attachTo: document.body, global: { stubs: { ApiStatusChip: true } } });
    pipeline.onPaletteApply(saved);
    return { wrapper, pipeline, added };
}

const step = async (pipeline: ReturnType<typeof useColorPipeline>, i: number) => {
    pipeline.applyColorString(`oklch(0.7 0.12 ${40 + i * 5})`);
    await nextTick();
};

describe("CurrentPaletteEditor · the row is measured when its list changes, never when the colour does", () => {
    for (const [name, saved] of [["a started palette", SAVED], ["an empty one", []]] as const) {
        it(`${name}: twenty colour steps read no child's box, and the add slot follows every one`, async () => {
            const { wrapper, pipeline } = editor([...saved]);
            await nextTick();
            await nextTick();
            reads = 0;
            for (let i = 0; i < 20; i++) {
                await step(pipeline, i);
                const slot = wrapper.find(".add-slot-ghost .watercolor-swatch").element as HTMLElement;
                expect(slot.style.getPropertyValue("--watercolor-color")).toBe(pipeline.cssColorOpaque.value);
            }
            expect(reads).toBe(0);
            wrapper.unmount();
        });
    }

    it("a colour being edited shows the live colour in its overlay, and the row is still not measured", async () => {
        const { wrapper, pipeline } = editor(SAVED, 1);
        await nextTick();
        await nextTick();
        reads = 0;
        for (let i = 0; i < 5; i++) await step(pipeline, i);
        const dots = wrapper.findAll(".edit-overlay .watercolor-swatch");
        expect(dots).toHaveLength(2);
        expect((dots[1]!.element as HTMLElement).style.getPropertyValue("--watercolor-color")).toBe(
            pipeline.cssColorOpaque.value,
        );
        expect(reads).toBe(0);
        wrapper.unmount();
    });

    it("the list still moves: a removal measures the row, and a press adds the colour as it stands", async () => {
        const { wrapper, pipeline, added } = editor(SAVED);
        await nextTick();
        await nextTick();
        reads = 0;
        pipeline.onPaletteApply(SAVED.slice(1));
        await nextTick();
        await nextTick();
        expect(reads).toBeGreaterThan(0);
        await step(pipeline, 3);
        await wrapper.find(".add-slot-ghost").trigger("click");
        expect(added).toEqual([pipeline.cssColorOpaque.value]);
        wrapper.unmount();
    });
});
