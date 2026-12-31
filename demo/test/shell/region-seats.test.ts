/**
 * A region that leaves the scene keeps its panes.
 *
 * Before: the row rendered only the scene's regions, so Atmosphere, which has
 * no inspector, unmounted the inspector's slot and the `<KeepAlive>` in it.
 * About, Palettes, Mix and Blob were each built again on their next visit
 * (Blob alone mounts 31 sliders). After: the seat stays, empty, and the pane
 * comes back out of the cache.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mount } from "@vue/test-utils";
import { defineComponent, h, markRaw, nextTick, onActivated, onDeactivated, onMounted, onUnmounted, shallowRef } from "vue";
import PaneSlot from "../../shell/PaneSlot.vue";
import { useRegionSeats } from "../../shell/useRegionSeats";
import type { ResolvedRegion } from "../../shell/usePaneRouter";

vi.mock("../../shell/usePaneRouter", () => ({
    PANE_LOAD_DELAY_MS: 200,
    PANE_PLATE_PHASE: "PanePlatePhase",
    preloadPane: () => null,
    resolvedPane: (component: unknown) => component,
}));
vi.mock("../../shell/viewSchema", () => ({ VIEW_MAP: { picker: {}, atmosphere: {} } }));
vi.mock("vue-router", () => ({ useRoute: () => ({ name: "picker" }) }));

let log: string[] = [];
const pane = (name: string) =>
    markRaw(
        defineComponent({
            name,
            setup() {
                onMounted(() => log.push(`${name} mounted`));
                onUnmounted(() => log.push(`${name} unmounted`));
                onActivated(() => log.push(`${name} activated`));
                onDeactivated(() => log.push(`${name} deactivated`));
                return () => h("div", { class: name }, name);
            },
        }),
    );
const region = (role: string, key: string, component = pane(key)) =>
    ({ role, key, label: key, component, props: {} }) as unknown as ResolvedRegion;

const stage = region("stage", "stage-pane");
const about = region("inspector", "about-pane");
const blob = region("inspector", "blob-pane");

/** App's row, reduced to its seats and slots. */
function row(first: ResolvedRegion[]) {
    const regions = shallowRef(first);
    const reports: [string, boolean, string][] = [];
    const wrapper = mount(
        defineComponent({
            setup() {
                const seats = useRegionSeats(regions);
                return () =>
                    seats.value.map(({ role, region }) =>
                        h("section", { key: role, "data-role": role, hidden: !region }, [
                            h(PaneSlot, {
                                component: region?.component ?? null,
                                componentKey: region?.key ?? "",
                                componentProps: region?.props ?? {},
                                transitionName: "vj-enter",
                                max: 4,
                                onMount: (instance: unknown, key: string) => {
                                    reports.push([role, instance !== null, key]);
                                },
                            }),
                        ]),
                    );
            },
        }),
        { global: { stubs: { transition: false } } },
    );
    const show = async (next: ResolvedRegion[]) => {
        regions.value = next;
        await nextTick();
        await nextTick();
    };
    return { wrapper, show, reports };
}

beforeEach(() => {
    log = [];
});
afterEach(() => vi.unstubAllGlobals());

describe("useRegionSeats · a region that leaves keeps its panes", () => {
    it("the inspector's pane is deactivated on the way out and activated on the way back, never rebuilt", async () => {
        const { wrapper, show } = row([stage, about]);
        await show([stage]);
        expect(log).toContain("about-pane deactivated");
        expect(log).not.toContain("about-pane unmounted");
        expect(wrapper.find('[data-role="inspector"]').attributes("hidden")).toBeDefined();
        await show([stage, about]);
        expect(wrapper.find(".about-pane").exists()).toBe(true);
        expect(wrapper.find('[data-role="inspector"]').attributes("hidden")).toBeUndefined();
        expect(log.filter((l) => l === "about-pane mounted")).toHaveLength(1);
        expect(log.filter((l) => l === "about-pane activated")).toHaveLength(2);
        wrapper.unmount();
        expect(log).toContain("about-pane unmounted");
    });

    it("a seat taken again shows the pane it is given in the same flush, and the cache holds both", async () => {
        const { wrapper, show, reports } = row([stage, about]);
        await show([stage]);
        await show([stage, blob]);
        expect(wrapper.find('[data-role="inspector"] .blob-pane').exists()).toBe(true);
        expect(reports.at(-1)).toEqual(["inspector", true, "blob-pane"]);
        await show([stage]);
        await show([stage, about]);
        expect(log.filter((l) => l === "about-pane mounted")).toHaveLength(1);
        wrapper.unmount();
    });

    it("an emptied seat reports that it holds no pane, and a scene that never had the region has no seat", async () => {
        const { wrapper, show, reports } = row([stage]);
        expect(wrapper.findAll("section")).toHaveLength(1);
        await show([stage, about]);
        reports.length = 0;
        await show([stage]);
        expect(reports.filter(([role]) => role === "inspector").every(([, held]) => !held)).toBe(true);
        expect(reports.some(([role]) => role === "inspector")).toBe(true);
        wrapper.unmount();
    });
});
