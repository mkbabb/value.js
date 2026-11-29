/**
 * O60 H repair: a Colors step mounts its new swatch before it writes the rest
 * of the page.
 *
 * Each swatch is a glass Button, and glass's press spring reads the root's
 * `--motion-tempo` (getComputedStyle on <html>) as the Button mounts. Read
 * while the page is unchanged, that costs nothing; read after the step has
 * already rewritten the count's figure and the scrubber, it forces the browser
 * to lay the page out mid-update. Measured on a phone (390, CPU 4x), that was
 * 10 to 14 ms of forced layout in every step, against production's 0 to 2 ms,
 * because the swatches had moved into the tray Surface's slot and so mounted
 * after the count's own update.
 *
 * The witness here is the order itself: at every tempo read the step makes,
 * the count's figure still shows the old count.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { computed, ref, type Ref } from "vue";
import { flushPromises, mount } from "@vue/test-utils";

const gen = vi.hoisted(() => ({ count: null as unknown as Ref<number> }));
const BASE = [
    "rgb(255, 0, 0)",
    "rgb(0, 0, 255)",
    "rgb(0, 128, 0)",
    "rgb(255, 165, 0)",
    "rgb(128, 0, 128)",
    "rgb(0, 128, 128)",
    "rgb(165, 42, 42)",
    "rgb(255, 192, 203)",
];

vi.mock("../../workbenches/generate/composables/useColorGeneration", () => ({
    useColorGeneration: () => {
        gen.count = ref(5);
        return {
            preset: ref("vibrant"),
            harmony: ref("golden"),
            count: gen.count,
            seed: ref(1),
            palette: computed(() => BASE.slice(0, gen.count.value)),
            regenerate: () => {},
        };
    },
}));

describe("O60 H: a Colors step mounts its swatch before it writes the count", () => {
    beforeEach(() => {
        vi.stubGlobal(
            "ResizeObserver",
            class {
                observe() {}
                unobserve() {}
                disconnect() {}
            },
        );
    });
    afterEach(() => {
        vi.restoreAllMocks();
        vi.unstubAllGlobals();
    });

    it("every tempo read in a step sees the page as it was before the step", async () => {
        const { default: GenerateControls } = await import(
            "../../workbenches/generate/GenerateControls.vue"
        );
        const wrapper = mount(GenerateControls, { attachTo: document.body });
        await flushPromises();

        const figure = () =>
            wrapper.get('[data-o18="generate-count"] .tabular-nums').text();
        expect(figure()).toBe("5");

        // Each tempo read glass's press spring makes, with the count's figure
        // as the page showed it at that moment.
        const seen: string[] = [];
        const real = globalThis.getComputedStyle.bind(globalThis);
        vi.spyOn(globalThis, "getComputedStyle").mockImplementation((el, pseudo) => {
            const style = real(el, pseudo);
            if (el !== document.documentElement) return style;
            const read = style.getPropertyValue.bind(style);
            style.getPropertyValue = (name: string) => {
                if (name === "--motion-tempo") seen.push(figure());
                return read(name);
            };
            return style;
        });

        for (const next of [6, 7, 8]) {
            seen.length = 0;
            gen.count.value = next;
            await flushPromises();
            expect(wrapper.findAll("[data-color-surface]")).toHaveLength(next);
            expect(figure()).toBe(String(next));
            // the new swatch's Button read the tempo, and read it first
            expect(seen.length).toBeGreaterThan(0);
            expect(seen).toEqual(seen.map(() => String(next - 1)));
        }
        wrapper.unmount();
    }, 30_000);
});
