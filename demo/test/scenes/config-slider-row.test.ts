/**
 * A drag on one configurator slider renders that slider's row and no other.
 * The rows were the pane's own template, with a new model-value array each
 * render, so one changed number patched every slider on the pane (31 on Blob).
 */
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { mount } from "@vue/test-utils";
import { markRaw, nextTick, reactive } from "vue";
import { Slider } from "@mkbabb/glass-ui/slider";
import ConfigSliderPane from "../../scenes/ConfigSliderPane.vue";

beforeEach(() => {
    vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
});
afterEach(() => vi.unstubAllGlobals());

const def = (key: string, label: string, step = 0.01) => ({ key, label, min: 0, max: 1, step });

function mountPane() {
    const config = reactive({ geometry: { radius: 0.5, wobble: 0.25 }, speed: 0.75 });
    const w = mount(ConfigSliderPane, {
        props: {
            config: config as unknown as Record<string, unknown>,
            defaults: markRaw({ geometry: markRaw({ radius: 0.1, wobble: 0.2 }), speed: 0.3 }),
            title: "Test",
            sections: [
                { title: "Geometry", defs: [def("geometry.radius", "Radius"), def("geometry.wobble", "Wobble")] },
                { title: "Motion", defs: [def("speed", "Speed")] },
            ],
        },
    });
    const sliders = w.findAllComponents(Slider);
    // Vue updates a child whose props a parent render changed through `update`.
    const patched: string[] = [];
    for (const s of sliders) {
        const instance = s.vm.$ as unknown as { update: () => void };
        const update = instance.update;
        instance.update = () => {
            patched.push(s.attributes("aria-label") ?? s.props("ariaLabel"));
            update();
        };
    }
    return { w, config, sliders, patched };
}

it("a drag patches the one slider under the hand", async () => {
    const { w, config, sliders, patched } = mountPane();
    for (const v of [0.51, 0.52, 0.53]) {
        sliders[0]!.vm.$emit("update:modelValue", [v]);
        await nextTick();
    }
    expect(config.geometry.radius).toBe(0.53);
    expect(patched).toHaveLength(3);
    expect(w.text()).toContain("0.53");
    w.unmount();
});

it("a flat key writes its own number, and Reset still reaches every row", async () => {
    const { w, config, sliders } = mountPane();
    sliders[2]!.vm.$emit("update:modelValue", [0.9]);
    await nextTick();
    expect(config.speed).toBe(0.9);
    await w.findAll("button").find((b) => b.text() === "Reset")!.trigger("click");
    await nextTick();
    expect(sliders.map((s) => s.props("modelValue"))).toEqual([[0.1], [0.2], [0.3]]);
    w.unmount();
});
