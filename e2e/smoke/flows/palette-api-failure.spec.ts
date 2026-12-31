import { test, expect, type Page, type Route } from "@playwright/test";
import { mainPane } from "../fixtures/dock";

/**
 * X.W11.api — W11.md ADDENDUM 2026-10-06 limb (a), COHESION §0eh.
 *
 * The palette API failed silently for ~6 weeks behind an expired certificate:
 * every fetch from color.babb.dev died at TLS and the wall said nothing a
 * person could act on. This is the limb's falsifier. A palette request that
 * fails — the route ABORTED (what a dead network or a refused certificate looks
 * like to `fetch`), a 503, or a body that is not the palette list — must:
 *
 *   1. leave an empty Browse wall on a plate that says the palette service
 *      couldn't be reached, with its own Retry — never the "No palettes
 *      published yet." of a true empty — and raise no toast over it (on a phone
 *      the toast covered controls to say what the page already said);
 *   2. where no plate says it (a wall that already holds palettes), raise ONE
 *      glass toast that names the failure and carries a Retry action, however
 *      many requests fail in the burst;
 *   3. recover through either Retry once the service answers.
 */

const palette = (slug: string, name: string) => ({
    slug,
    name,
    colors: [{ css: "#2563eb" }, { css: "#e11d48" }],
    userSlug: "gallery",
    voteCount: 0,
    voted: false,
    isLocal: false,
});
const BEFORE = palette("before-the-outage", "Before The Outage");
const AFTER = palette("after-the-outage", "After The Outage");

type Failure = (route: Route) => Promise<void>;

const FAILURES: ReadonlyArray<{ name: string; fail: Failure; names: RegExp; plate?: RegExp }> = [
    {
        name: "aborted (network / TLS)",
        fail: (route) => route.abort("failed"),
        names: /network|TLS/i,
    },
    {
        name: "503",
        fail: (route) =>
            route.fulfill({
                status: 503,
                contentType: "application/json",
                body: JSON.stringify({ error: "upstream down" }),
            }),
        names: /503/,
        // The wall prints the status in words.
        plate: /Service Unavailable/,
    },
    {
        name: "malformed body",
        fail: (route) =>
            route.fulfill({
                status: 200,
                contentType: "text/html",
                body: "<!doctype html><title>not the palette list</title>",
            }),
        names: /malformed|not the palette list|unreadable/i,
    },
];

/** The glass Toaster's viewport (reka `ToastViewport`, role=region). */
function toasts(page: Page) {
    return page
        .getByRole("region", { name: /Notifications/ })
        .getByRole("listitem");
}

/** The palette list, healthy or failing by turns. */
async function serve(page: Page, fail: Failure, first: (typeof BEFORE)[] | null) {
    const service = { list: first, failed: 0 };
    await page.route("**/palettes?**", (route) => {
        if (service.list) {
            return route.fulfill({
                status: 200,
                contentType: "application/json",
                // One card and more behind it, so the wall offers its next page.
                body: JSON.stringify({ data: service.list, nextCursor: "next", hasMore: true }),
            });
        }
        service.failed++;
        return fail(route);
    });
    return service;
}

for (const { name, fail, names, plate: says = names } of FAILURES) {
    test(`palette API ${name}, an empty wall: the plate says it with Retry, and no toast repeats it`, async ({ page }) => {
        const service = await serve(page, fail, null);
        await page.goto("/#/browse");
        const main = mainPane(page);
        await expect(main).toBeVisible();

        const plate = main.getByRole("alert");
        await expect(plate).toContainText("Couldn't reach the palette service.");
        await expect(plate).toContainText(says);
        await expect(main).not.toContainText("No palettes published yet.");
        await expect(toasts(page)).toHaveCount(0);

        // Each press lands on the settled plate (the wall swaps it out and back in).
        for (const atLeast of [2, 3]) {
            await expect(async () => {
                await plate.getByRole("button", { name: "Retry" }).click({ timeout: 2_000 });
                expect(service.failed).toBeGreaterThanOrEqual(atLeast);
            }).toPass();
            await expect(plate).toContainText("Couldn't reach the palette service.");
        }
        await expect(toasts(page)).toHaveCount(0);

        service.list = [AFTER];
        await plate.getByRole("button", { name: "Retry" }).click();
        await expect(main.getByRole("article", { name: `Palette: ${AFTER.name}` })).toBeVisible();
        await expect(main).not.toContainText("Couldn't reach the palette service.");
    });

    test(`palette API ${name}, a wall that stands: one toast with Retry`, async ({ page }) => {
        const service = await serve(page, fail, [BEFORE]);
        await page.goto("/#/browse");
        const main = mainPane(page);
        const card = main.getByRole("article", { name: `Palette: ${BEFORE.name}` });
        await expect(card).toBeVisible();

        // The next page is asked for twice, and the service has gone.
        service.list = null;
        const more = main.getByRole("button", { name: "Load more" });
        const toast = toasts(page);
        for (let press = 0; press < 2; press++) {
            await more.click();
            await expect(main.getByText(/More palettes could not load/)).toBeVisible();
            await expect(toast).toHaveCount(1);
            await expect(card).toBeVisible();
        }
        await expect(toast).toContainText("Couldn't reach the palette service");
        await expect(toast).toContainText(names);

        service.list = [BEFORE, AFTER];
        await toast.getByRole("button", { name: "Retry" }).click();
        await expect(main.getByRole("article", { name: `Palette: ${AFTER.name}` })).toBeVisible();
        await expect(toast).toHaveCount(0);
    });
}
