/**
 * A scheme flip reads every ground its inks stand on in one pass, once the
 * root's class is on, and then writes the inks together. The reads were spread
 * between the writes, so each forced a restyle of the whole document (8 to 11
 * of them, 506 to 554 ms of the flip's task on a throttled phone), and the
 * inks were solved before the class turned, on the plates of the scheme that
 * was leaving. A flip back to a scheme already measured reads nothing.
 *
 * glass's own dark store runs here; the cascade is the stub (jsdom resolves no
 * custom property), and it answers by the class on the root.
 */
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { computed, createApp, defineComponent, h, nextTick, ref, watch } from "vue";
import { useGlobalDark } from "@mkbabb/glass-ui/dark";
import { INK_AMBIENT_KEY } from "../../color-session/keys";
import { useChromeAccentFn, useContrastSafeColor } from "../../color-session/useContrastSafeColor";

const root = document.documentElement;
const dark = () => root.classList.contains("dark");
/** What the page did, in order: `r` a computed-style read, `w` a root ink write. */
let log: string[] = [];
/** The plates the band's reads found, by the class they were read under. */
let undo: (() => void)[] = [];

beforeEach(() => {
    log = [];
    const real = window.getComputedStyle.bind(window);
    vi.stubGlobal("getComputedStyle", (el: Element) => {
        log.push("r");
        const cs = real(el);
        return new Proxy(cs, {
            get: (t, k) => {
                if (k === "getPropertyValue") {
                    return (name: string) =>
                        name === "--color-gold" ? "light-dark(#a07a10, #e8c547)"
                        : name === "--destructive" ? "light-dark(#c42020, #ff6b6b)"
                        : t.getPropertyValue(name);
                }
                const plate = el.matches("[data-ink-probe], .dock-plate");
                if (k === "backgroundColor") return plate ? (dark() ? "rgba(20, 20, 20, 0.9)" : "rgba(245, 245, 245, 0.9)") : "";
                return Reflect.get(t, k);
            },
        });
    });
    const write = root.style.setProperty.bind(root.style);
    vi.spyOn(root.style, "setProperty").mockImplementation((name, value) => {
        if (name.startsWith("--ink")) log.push("w");
        write(name, value);
    });
});
afterEach(() => {
    undo.forEach((f) => f());
    undo = [];
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
});

it("reads the grounds together, then writes; a flip back reads nothing", async () => {
    const { isDark } = useGlobalDark();
    isDark.value = false;
    await nextTick();
    const host = document.createElement("div");
    document.body.appendChild(host);
    const ambient = computed(() => 0.5);
    let plateInk = () => "";
    const Band = defineComponent({
        setup() {
            const plate = ref<Element | null>(null);
            const { plateCss } = useChromeAccentFn(plate);
            return () => h("div", { style: { color: plateCss() ?? "inherit" } }, [h("i", { class: "dock-plate", ref: plate })]);
        },
    });
    const app = createApp(
        defineComponent({
            setup() {
                const inks = useContrastSafeColor(computed(() => "oklch(0.62 0.18 40)"), ambient);
                plateInk = () => root.style.getPropertyValue("--ink-primary");
                for (const [token, ink] of [
                    ["--ink-primary", inks.plateInkCss],
                    ["--ink-floating-primary", inks.floatingInkCss],
                    ["--ink-modal-destructive", inks.modalDestructiveInkCss],
                    ["--ink-gold", inks.goldInkCss],
                ] as const) {
                    watch(ink, (css) => root.style.setProperty(token, css), { immediate: true });
                }
                return () => h(Band);
            },
        }),
    );
    app.provide(INK_AMBIENT_KEY, ambient);
    app.mount(host);
    undo.push(() => (app.unmount(), host.remove()));
    await nextTick();
    const light = plateInk();

    log = [];
    isDark.value = true;
    await nextTick();
    expect(dark()).toBe(true);
    const firstWrite = log.indexOf("w");
    expect(firstWrite).toBeGreaterThan(0);
    expect(log.slice(firstWrite)).not.toContain("r");
    // Each ink is written once, and the page's ink left the light plate's.
    expect(log.filter((e) => e === "w").length).toBeLessThanOrEqual(4);
    expect(plateInk()).not.toBe(light);

    log = [];
    isDark.value = false;
    await nextTick();
    expect(log).not.toContain("r");
    expect(plateInk()).toBe(light);
});
