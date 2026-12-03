/**
 * c19 repair (the judge on 72e75034a): the colour address's echo guard.
 *
 * The model-to-address sync remembers what it wrote, so its own write coming
 * back through the route is not read as news (it set the picker's text, and
 * a space CSS cannot spell, ICtCp or Jzazbz, snapped back to OKLCh). It never
 * forgot it: an address the sync had once written was ignored for good, so a
 * reader who followed a link away and came back to it (the back button, the
 * same link again) before the sync wrote again kept the colour they had left.
 * The echo is now consumed when it comes back.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { defineComponent, nextTick, shallowRef, type ShallowRef } from "vue";
import { mount, type VueWrapper } from "@vue/test-utils";
import { createMemoryHistory, createRouter, type Router } from "vue-router";

import { useColorUrl } from "../../color-session/useColorUrl";
import { createDefaultColorModel, resolveColorSpace, type ColorModel } from "../../color-session/color-model";
import { convertPickerColor, parsePickerColor } from "../../color-session/picker-color";

let wrapper: VueWrapper | null = null;

async function host(): Promise<{ router: Router; model: ShallowRef<ColorModel> }> {
    const router = createRouter({
        history: createMemoryHistory(),
        routes: [{ path: "/", name: "home", component: { render: () => null } }],
    });
    await router.push("/");
    await router.isReady();
    const model = shallowRef<ColorModel>(createDefaultColorModel());
    const updateModel = (patch: Partial<ColorModel>) => {
        model.value = { ...model.value, ...patch };
    };
    const Host = defineComponent({
        setup() {
            useColorUrl({ model, updateModel });
            return () => null;
        },
    });
    wrapper = mount(Host, { global: { plugins: [router] } });
    // The sync arms after the mount's own flush.
    await nextTick();
    await nextTick();
    return { router, model };
}

/** The model's own move to `space` (a pick in the picker), the colour carried across. */
function pick(model: { value: ColorModel }, space: ColorModel["selectedColorSpace"]) {
    model.value = {
        ...model.value,
        selectedColorSpace: space,
        color: convertPickerColor(model.value.color, resolveColorSpace(space)),
    };
}

describe("the colour address's echo guard", () => {
    beforeEach(() => {
        vi.useFakeTimers();
    });
    afterEach(() => {
        wrapper?.unmount();
        wrapper = null;
        vi.useRealTimers();
    });

    it("ignores the sync's own write once, then reads that address as news again", async () => {
        const { router, model } = await host();

        // The reader picks Lab; the sync writes it to the address, and its
        // echo changes nothing.
        pick(model, "lab");
        await vi.advanceTimersByTimeAsync(400);
        const wrote = { ...router.currentRoute.value.query };
        expect(wrote.space, "the sync wrote the pick").toBe("lab");
        const picked = model.value;
        await vi.advanceTimersByTimeAsync(400);
        expect(model.value, "the sync's own echo is not news").toBe(picked);

        // A link takes the page to another colour in OKLCh...
        const away = "oklch(62% 0.14 145)";
        await router.replace({ query: { space: "oklch", color: away } });
        await vi.advanceTimersByTimeAsync(0);
        expect(model.value.selectedColorSpace).toBe("oklch");
        expect(model.value.color).toEqual(convertPickerColor(parsePickerColor(away), resolveColorSpace("oklch")));

        // ...and the reader comes straight back to the address the sync once
        // wrote, before the sync writes again: that is news.
        await router.replace({ query: wrote });
        await vi.advanceTimersByTimeAsync(0);
        expect(model.value.selectedColorSpace, "the address the reader came back to was ignored").toBe("lab");
    });
});
