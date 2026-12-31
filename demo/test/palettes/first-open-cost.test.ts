/**
 * The wall's first cost (/browse with fifty palettes on a slow phone: one task
 * of about a second). The wall mounts its first screenful, then a few cards
 * after each painted frame; a card seats its detail band when it first opens.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import { computed, defineComponent, h, nextTick, ref, shallowRef } from "vue";
import PaletteInspector from "../../palettes/inspector/PaletteInspector.vue";
import { CARDS_PER_FRAME, FIRST_CARDS, useStagedMount } from "../../palettes/useStagedMount";
import { API_CLIENT_KEY, createApiClient } from "../../platform/transport/useApiClient";
import { INK_AMBIENT_KEY, SELECTED_ENTITY_KEY } from "../../color-session/keys";
import type { Palette } from "../../palettes/types";

const frames: (() => void)[] = [];
vi.mock("../../shell/afterPaint", () => ({
    afterPaint: (run: () => void) => frames.push(run),
}));
beforeEach(() => (frames.length = 0));

const CARD = 100;

function mountWall(length: number) {
    const items = shallowRef(Array.from({ length }, (_, i) => i));
    const seated = ref(true);
    let stage!: ReturnType<typeof useStagedMount<number>>;
    const wrapper = mount(
        defineComponent({
            setup() {
                const list = shallowRef<HTMLElement | null>(null);
                stage = useStagedMount(items, list);
                return () =>
                    seated.value
                        ? h(
                              "div",
                              {
                                  ref: (el) => {
                                      if (el === null) return void (list.value = null);
                                      const box = el as HTMLElement;
                                      Object.defineProperty(box, "offsetHeight", {
                                          configurable: true,
                                          get: () =>
                                              stage.shown.value.length * CARD +
                                              stage.restBlockSize.value,
                                      });
                                      list.value = box;
                                  },
                              },
                              stage.shown.value.map((i) => h("i", { key: i })),
                          )
                        : null;
            },
        }),
    );
    return { wrapper, items, seated, stage };
}
const cards = (w: ReturnType<typeof mountWall>["wrapper"]) => w.findAll("i").length;
async function paint() {
    frames.shift()?.();
    await nextTick();
}

describe("the wall joins its cards after painted frames", () => {
    it("mounts one screenful, then a few a frame, and keeps the page's length", async () => {
        const { wrapper, stage } = mountWall(50);
        await nextTick();
        expect(cards(wrapper)).toBe(FIRST_CARDS);
        let steps = 0;
        while (frames.length > 0) {
            const before = cards(wrapper);
            await paint();
            steps++;
            expect(cards(wrapper) - before).toBeLessThanOrEqual(CARDS_PER_FRAME);
            expect(cards(wrapper) * CARD + stage.restBlockSize.value).toBe(50 * CARD);
        }
        expect(cards(wrapper)).toBe(50);
        expect(stage.restBlockSize.value).toBe(0);
        expect(steps).toBe(Math.ceil((50 - FIRST_CARDS) / CARDS_PER_FRAME));
    });

    it("stages only what a longer list adds", async () => {
        const { wrapper, items } = mountWall(10);
        await nextTick();
        while (frames.length > 0) await paint();
        expect(cards(wrapper)).toBe(10);
        items.value = Array.from({ length: 60 }, (_, i) => i);
        await nextTick();
        expect(cards(wrapper)).toBeGreaterThanOrEqual(10);
        expect(cards(wrapper)).toBeLessThanOrEqual(10 + CARDS_PER_FRAME);
        while (frames.length > 0) await paint();
        expect(cards(wrapper)).toBe(60);
    });

    it("waits for the wall, and a wall mounted anew starts from its first screenful", async () => {
        const { wrapper, seated, stage } = mountWall(50);
        await nextTick();
        while (frames.length > 0) await paint();
        seated.value = false;
        stage.restart();
        await nextTick();
        expect(frames).toHaveLength(0);
        seated.value = true;
        await nextTick();
        expect(cards(wrapper)).toBe(FIRST_CARDS);
        while (frames.length > 0) await paint();
        expect(cards(wrapper)).toBe(50);
    });

    it("stops with its owner", async () => {
        const { wrapper } = mountWall(50);
        await nextTick();
        wrapper.unmount();
        await paint();
        expect(frames).toHaveLength(0);
    });
});

const PALETTE: Palette = {
    id: "p-1",
    name: "Band",
    slug: "band",
    colors: [{ css: "#123456", position: 0 }],
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    isLocal: true,
};

describe("a card seats its detail band when it first opens", () => {
    const BAND = '[data-slot="collapsible-content"]';
    const mountCard = (props: Record<string, unknown>) =>
        mount(PaletteInspector, {
            props: { palette: PALETTE, ...props },
            global: {
                stubs: { transition: true },
                provide: {
                    [API_CLIENT_KEY as symbol]: createApiClient(),
                    [INK_AMBIENT_KEY as symbol]: computed(() => 0.5),
                    [SELECTED_ENTITY_KEY as symbol]: shallowRef([]),
                },
            },
            attachTo: document.body,
        });
    afterEach(() => (document.body.innerHTML = ""));

    it("a closed card measures nothing and holds no band", async () => {
        const reads = vi.spyOn(HTMLElement.prototype, "getBoundingClientRect");
        try {
            const card = mountCard({ expanded: false });
            await flushPromises();
            expect(card.find(BAND).exists()).toBe(false);
            expect(reads).not.toHaveBeenCalled();
        } finally {
            reads.mockRestore();
        }
    });

    it("the first opening seats the band closed, then unfolds it", async () => {
        const card = mountCard({ expanded: false });
        void card.setProps({ expanded: true });
        await nextTick();
        expect(card.get(BAND).attributes("data-state")).toBe("closed");
        await flushPromises();
        expect(card.get(BAND).attributes("data-state")).toBe("open");
        await card.setProps({ expanded: false });
        await flushPromises();
        expect(card.get(BAND).attributes("data-state")).toBe("closed");
    });

    it("a card mounted open shows its band at once", () => {
        expect(mountCard({ expanded: true }).find(BAND).exists()).toBe(true);
    });
});
