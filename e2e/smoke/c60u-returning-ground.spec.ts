import { test, expect, type Page } from "@playwright/test";

/**
 * O60 C, the returning visitor (c17): a saved colour paints from the first
 * frame, even when its ground record cannot paint this load.
 *
 * The ground record (`color-picker-ground`) carries the version of the derive
 * that wrote it and its scheme, and the boot refuses a record from an older
 * derive or the other scheme. Before, a refused record painted the first-visit
 * constants (the default pink, plum in dark) until the app derived the saved
 * colour some 260 ms in: everyone with a saved colour saw it on the first
 * visit after a derive change, and on the first visit in the other scheme. The
 * boot now derives the stored colour itself, as it does a share link's.
 *
 * The storage is what production (master ad3a4df63, record version 5) leaves
 * after a visit on brown. Every frame from the first is read: the ground's
 * four stops must be the stops the app settles on, from the first frame on.
 */

const SAVED = { inputColor: "rgb(165 42 42)", savedColors: [] };
const V5_RECORD = {
    light: { stops: ["#912f52", "#af3644", "#c14b33", "#c66a33"], scheme: "light", deriveVersion: 5 },
    dark: { stops: ["#6a0232", "#860224", "#982309", "#9e4600"], scheme: "dark", deriveVersion: 5 },
} as const;

test.beforeEach(({}, testInfo) => {
    testInfo.setTimeout(120_000);
});

/** Plant the storage once per test, before any page script; sample the ground's stops on every frame of every load. */
async function plantAndSample(page: Page, store: Record<string, string>) {
    await page.addInitScript((st) => {
        try {
            if (!sessionStorage.getItem("__planted")) {
                for (const [k, v] of Object.entries(st)) localStorage.setItem(k, v);
                sessionStorage.setItem("__planted", "1");
            }
        } catch {}
        const w = window as unknown as { __ground: { t: number; stops: string[] }[] };
        w.__ground = [];
        const t0 = performance.now();
        const tick = () => {
            const cs = getComputedStyle(document.documentElement);
            w.__ground.push({
                t: Math.round(performance.now() - t0),
                stops: [0, 1, 2, 3].map((i) => cs.getPropertyValue(`--saved-bg-${i}`).trim()),
            });
            if (performance.now() - t0 < 3000) requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
    }, store);
}

const hexToRgb = (hex: string) =>
    `rgb(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(", ")})`;

/** Wait for the app to settle and rewrite the record, then read every sampled frame against it. */
async function framesAgainstSettled(page: Page, scheme: "light" | "dark") {
    await expect(page.locator(".glass-dock").first()).toBeVisible({ timeout: 60_000 });
    await expect
        .poll(
            () =>
                page.evaluate(() => {
                    const rec = JSON.parse(localStorage.getItem("color-picker-ground") ?? "null");
                    return rec && rec.deriveVersion !== 5 ? rec.scheme : null;
                }),
            { timeout: 15_000 },
        )
        .toBe(scheme);
    await page.waitForTimeout(3200);
    const settled = await page.evaluate(
        () => (JSON.parse(localStorage.getItem("color-picker-ground")!) as { stops: string[] }).stops,
    );
    const frames = await page.evaluate(() => (window as unknown as { __ground: { t: number; stops: string[] }[] }).__ground);
    return { settled: settled.map(hexToRgb), frames };
}

for (const scheme of ["light", "dark"] as const) {
    test(`a saved colour with a ground record from an older derive paints from the first frame (${scheme})`, async ({
        page,
    }) => {
        await page.emulateMedia({ colorScheme: scheme });
        await plantAndSample(page, {
            "vueuse-color-scheme": scheme,
            "color-picker": JSON.stringify(SAVED),
            "color-picker-ground": JSON.stringify(V5_RECORD[scheme]),
        });
        await page.goto("/#/", { waitUntil: "load" });
        const { settled, frames } = await framesAgainstSettled(page, scheme);
        expect(frames.length, "frames sampled from the first").toBeGreaterThan(10);
        const off = frames.filter((f) => f.stops.join() !== settled.join());
        expect(off, `every frame's ground is the settled ${settled.join(" ")}`).toEqual([]);
    });
}

test("a saved colour whose record was written in the other scheme paints from the first frame", async ({ page }) => {
    // A visit in light writes the current record, light; the next visit is in dark.
    await page.emulateMedia({ colorScheme: "light" });
    await plantAndSample(page, { "vueuse-color-scheme": "light", "color-picker": JSON.stringify(SAVED) });
    await page.goto("/#/", { waitUntil: "load" });
    await framesAgainstSettled(page, "light");

    await page.emulateMedia({ colorScheme: "dark" });
    await page.evaluate(() => localStorage.setItem("vueuse-color-scheme", "dark"));
    await page.reload({ waitUntil: "load" });
    const { settled, frames } = await framesAgainstSettled(page, "dark");
    expect(frames.length, "frames sampled from the first").toBeGreaterThan(10);
    const off = frames.filter((f) => f.stops.join() !== settled.join());
    expect(off, `every frame's ground is the settled dark ${settled.join(" ")}`).toEqual([]);
});
