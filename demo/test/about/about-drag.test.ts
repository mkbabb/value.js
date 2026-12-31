/**
 * About, out of sight, stands still while the picker's colour moves.
 *
 * On a phone About lies under the picker for the whole drag. The road and the
 * mixing figure already hold there, but the pane was rendered on every colour
 * step (its colour came down as props from the shell), and the channel names
 * took the live accent inline on every frame. It now takes the colour once,
 * when the drag ends or when it comes into sight.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import { computed, defineComponent, h, nextTick, provide, ref, shallowRef } from "vue";
import { createMemoryHistory, createRouter } from "vue-router";
import { createDefaultColorModel, type ColorModel } from "../../color-session/color-model";
import { COLOR_MODEL_KEY, CSS_COLOR_KEY, INK_AMBIENT_KEY, SAFE_ACCENT_KEY } from "../../color-session/keys";
import { useColorPipeline } from "../../color-session/useColorPipeline";
vi.mock("../../scenes/about/markdown/loaded", () => {
    const doc = { default: { render: () => null } };
    return { loadedDoc: () => doc, loadDoc: () => Promise.resolve(doc), preloadDoc: () => {} };
});

import AboutPane from "../../scenes/about/AboutPane.vue";

type Report = (entries: Partial<IntersectionObserverEntry>[]) => void;
let watched: { report: Report; targets: Element[] }[] = [];
let renders = 0;
const all = (isIntersecting: boolean) => {
    for (const w of [...watched]) for (const el of w.targets) w.report([{ isIntersecting, target: el }]);
};

beforeEach(() => {
    watched = [];
    vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
    vi.stubGlobal(
        "IntersectionObserver",
        class {
            entry: { report: Report; targets: Element[] };
            constructor(report: Report) {
                this.entry = { report, targets: [] };
                watched.push(this.entry);
            }
            observe(el: Element) { this.entry.targets.push(el); }
            unobserve() {}
            disconnect() { watched = watched.filter((w) => w !== this.entry); }
            takeRecords() { return []; }
        },
    );
    vi.stubGlobal("requestIdleCallback", (cb: () => void) => setTimeout(cb, 0));
    Object.defineProperty(document, "fonts", { configurable: true, value: { ready: Promise.resolve(), addEventListener() {}, removeEventListener() {} } });
});
afterEach(() => vi.unstubAllGlobals());

async function about() {
    const model = shallowRef<ColorModel>(createDefaultColorModel());
    const live = ref(false);
    let pipeline!: ReturnType<typeof useColorPipeline>;
    const Host = defineComponent({
        setup() {
            pipeline = { ...useColorPipeline(model), colourLive: computed(() => live.value) };
            provide(COLOR_MODEL_KEY, pipeline);
            provide(CSS_COLOR_KEY, pipeline.cssColorOpaque);
            provide(SAFE_ACCENT_KEY, pipeline.cssColorOpaque);
            provide(INK_AMBIENT_KEY, computed(() => 0.62));
            return () => h(AboutPane);
        },
    });
    const router = createRouter({ history: createMemoryHistory(), routes: [{ path: "/", name: "picker", component: { render: () => null } }] });
    await router.push("/");
    const wrapper = mount(Host, { attachTo: document.body, global: { plugins: [router], mixins: [{ beforeUpdate() { renders++; } }] } });
    await vi.waitFor(() => expect(wrapper.find("[data-guide-section]").exists()).toBe(true), { timeout: 20000 });
    await vi.waitFor(() => expect(wrapper.find("[data-veiled]").exists()).toBe(false), { timeout: 5000 });
    await flushPromises();
    let writes: MutationRecord[] = [];
    const seen = new MutationObserver((r) => writes.push(...r));
    seen.observe(wrapper.element.parentElement ?? wrapper.element, { subtree: true, attributes: true, characterData: true, childList: true });
    const step = async (i: number) => {
        pipeline.applyColorString(`oklch(0.7 0.12 ${40 + i * 5})`);
        await nextTick();
        await nextTick();
    };
    const take = () => {
        writes.push(...seen.takeRecords());
        const w = writes;
        writes = [];
        return w;
    };
    return { wrapper, pipeline, live, step, take };
}

/** `css` as the style engine prints it back. */
const printed = (css: string) => {
    const el = document.createElement("i");
    el.style.color = css;
    return el.style.color;
};
/** The label's first lines in sight, everything below them out of it. */
const labelTop = (label: Element) => {
    for (const w of [...watched])
        for (const el of w.targets) w.report([{ isIntersecting: el === label || el.contains(label), target: el }]);
};
const ink = (w: Awaited<ReturnType<typeof about>>["wrapper"]) =>
    (w.find('[data-o18="component-name"]').element as HTMLElement).style.color;
const road = (w: Awaited<ReturnType<typeof about>>["wrapper"]) => w.find("[data-road]").text();

describe("About · a drag it cannot be seen behind", () => {
    it("renders and writes nothing while out of sight, and takes the settled colour once the drag ends", async () => {
        const { wrapper, pipeline, live, step, take } = await about();
        all(false);
        live.value = true;
        await nextTick();
        const before = road(wrapper);
        take();
        renders = 0;
        for (let i = 0; i < 20; i++) await step(i);
        expect(take().length, "writes under About").toBe(0);
        expect(renders, "renders under About").toBe(0);
        live.value = false;
        await nextTick();
        await nextTick();
        expect(road(wrapper)).not.toBe(before);
        expect(road(wrapper)).toContain("135");
        expect(ink(wrapper)).toBe(printed(pipeline.cssColorOpaque.value));
        wrapper.unmount();
    });

    it("the label's first lines in sight do not count for its channels", async () => {
        const { wrapper, live, step, take } = await about();
        labelTop(wrapper.find(".nutrition-label").element);
        live.value = true;
        await nextTick();
        take();
        for (let i = 0; i < 5; i++) await step(i);
        expect(take().length).toBe(0);
        wrapper.unmount();
    });

    it("in sight it follows every step, and scrolled into sight in mid-drag it takes the colour as it stands", async () => {
        const { wrapper, pipeline, live, step } = await about();
        all(true);
        live.value = true;
        await nextTick();
        for (let i = 0; i < 3; i++) {
            await step(i);
            expect(road(wrapper)).toContain(String(40 + i * 5));
            expect(ink(wrapper)).toBe(printed(pipeline.cssColorOpaque.value));
        }
        all(false);
        await nextTick();
        await step(10);
        expect(road(wrapper)).not.toContain("90");
        all(true);
        await nextTick();
        await nextTick();
        expect(road(wrapper)).toContain("90");
        expect(ink(wrapper)).toBe(printed(pipeline.cssColorOpaque.value));
        wrapper.unmount();
    });
});
