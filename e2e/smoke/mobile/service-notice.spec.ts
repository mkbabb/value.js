import { test, expect } from "@playwright/test";
import { mainPane } from "../fixtures/dock";
import { routeBrowsePalettes } from "../fixtures/browse-palettes";

/**
 * The palette-service notice on a phone leaves the dock free, and goes by
 * itself. It stood over the dock at the top of a 390 px screen and took the
 * taps meant for Home and the menus; the tap that failed then gave it focus,
 * which held it there for good.
 */

test.use({ viewport: { width: 390, height: 844 } });

test("the notice covers no dock control, and a tap on it does not keep it up", async ({ page }) => {
    await routeBrowsePalettes(page);
    await page.goto("/#/browse", { waitUntil: "domcontentloaded" });
    const main = mainPane(page);
    await expect(main.getByRole("article").first()).toBeVisible({ timeout: 60_000 });

    // The next page is asked for, and the service has gone.
    await page.unrouteAll({ behavior: "ignoreErrors" });
    await page.route("**/palettes?**", (route) => route.abort("failed"));
    await main.getByRole("button", { name: "Load more" }).tap();
    const notice = page.getByRole("region", { name: /Notifications/ }).getByRole("listitem");
    await expect(notice).toBeVisible();

    const covered = () =>
        page.evaluate(() => {
            const dock = document.querySelector("nav.dock-band")!;
            return [...dock.querySelectorAll("button, [role=combobox], a")]
                .map((el) => ({ el, r: el.getBoundingClientRect() }))
                .filter(({ r }) => r.width > 0 && r.height > 0)
                .filter(({ el, r }) => {
                    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
                    return hit !== null && hit.closest('[data-slot="toast"]') !== null && !el.contains(hit);
                })
                .map(({ el }) => el.getAttribute("aria-label") ?? el.textContent);
        });
    expect(await covered()).toEqual([]);

    const box = (await notice.boundingBox())!;
    await page.touchscreen.tap(box.x + box.width / 3, box.y + box.height / 2);
    // Ten seconds from the failure, and its leave.
    await expect(notice).toHaveCount(0, { timeout: 13_000 });
});
