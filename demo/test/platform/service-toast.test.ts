/**
 * The palette-service notice. It stands ten seconds and goes. A tap on it used
 * to keep it up for good (reka holds a toast that has focus, and a tap leaves
 * focus there), and it was raised over a page that already said the same thing
 * with its own Retry.
 */
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { mount, flushPromises, type VueWrapper } from "@vue/test-utils";
import { nextTick } from "vue";
import { Toaster } from "@mkbabb/glass-ui/toast";
import { onServiceRetry, reportServiceProblem, serviceProblem } from "../../platform/transport/useApiClient";
import type { ApiProblem } from "../../platform/transport/api-problem";

const problem = { summary: "No response" } as unknown as ApiProblem;
const notice = () => document.querySelector<HTMLElement>('[data-slot="toast"][data-state="open"]');
let w: VueWrapper;
let keyboard = false;
let clock = Date.now();

beforeEach(async () => {
    // Each test starts past the last one's burst.
    vi.useFakeTimers({ now: (clock += 600_000) });
    keyboard = false;
    vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
    // jsdom answers `:focus-visible` for any focus; the modality is the test's.
    const matches = Element.prototype.matches;
    vi.spyOn(Element.prototype, "matches").mockImplementation(function (this: Element, s: string) {
        return s === ":focus-visible" ? keyboard && document.activeElement === this : matches.call(this, s);
    });
    w = mount(Toaster, { attachTo: document.body });
    await flushPromises();
});
afterEach(async () => {
    vi.advanceTimersByTime(60_000);
    await nextTick();
    w.unmount();
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
});

async function raise() {
    reportServiceProblem(problem);
    await nextTick();
    await nextTick();
    expect(notice()?.textContent).toContain("Couldn't reach the palette service");
}
const pass = async (ms: number) => {
    vi.advanceTimersByTime(ms);
    await nextTick();
};

it("goes after ten seconds, tapped or not", async () => {
    await raise();
    await pass(3_000);
    notice()!.focus();
    await pass(1);
    expect(notice()!.contains(document.activeElement)).toBe(false);
    await pass(7_100);
    expect(notice()).toBeNull();
});

it("stays while a keyboard user is on it", async () => {
    await raise();
    keyboard = true;
    notice()!.querySelector("button")!.focus();
    await pass(30_000);
    expect(notice()).not.toBeNull();
    (document.activeElement as HTMLElement).blur();
    await pass(10_100);
    expect(notice()).toBeNull();
});

it("is not raised where the page says it, and is again once it does not", async () => {
    let says = true;
    const off = onServiceRetry(() => {}, () => says);
    reportServiceProblem(problem);
    await nextTick();
    await nextTick();
    expect(serviceProblem.value).toEqual(problem);
    expect(notice()).toBeNull();
    says = false;
    await raise();
    off();
});
