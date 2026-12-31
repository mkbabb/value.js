import { test, expect } from "@playwright/test";

/**
 * Each channel ring carries its needle, a hairline at the ring's centre. On a
 * touch screen glass draws a hit band past the rail's ends in the thumb's
 * `::after` and places it by the slider's value, so a needle drawn in the same
 * pseudo-element leaves its ring and takes the band away.
 */
for (const { touch, ...viewport } of [
    { width: 1440, height: 900, touch: false },
    { width: 390, height: 844, touch: true },
]) {
    test.describe(`the channel needles at ${viewport.width}`, () => {
        test.use({ viewport, hasTouch: touch, isMobile: touch });

        test("each stands at the centre of its ring", async ({ page }) => {
            test.setTimeout(120_000);
            await page.goto("/#/?color=brown", { waitUntil: "load" });
            const thumbs = page.locator(".channel-slider .slider-thumb");
            await expect(thumbs.first()).toBeVisible({ timeout: 60_000 });
            await page.waitForTimeout(1500);
            const rows = await thumbs.evaluateAll((els) =>
                els.map((el) => {
                    const painted = (["::before", "::after"] as const).flatMap((pseudo) => {
                        const cs = getComputedStyle(el, pseudo);
                        if (cs.content === "none" || cs.backgroundColor === "rgba(0, 0, 0, 0)") return [];
                        const m = new DOMMatrix(cs.transform);
                        const [tx = 0, ty = 0] = cs.translate === "none" ? [] : cs.translate.split(" ").map(parseFloat);
                        return [
                            {
                                width: parseFloat(cs.width),
                                dx: parseFloat(cs.left) + parseFloat(cs.width) / 2 + m.e + tx - el.clientWidth / 2,
                                dy: parseFloat(cs.top) + parseFloat(cs.height) / 2 + m.f + ty - el.clientHeight / 2,
                            },
                        ];
                    });
                    return { painted, band: parseFloat(getComputedStyle(el, "::after").width), ring: el.clientWidth };
                }),
            );
            expect(rows.length, "the channel rings").toBeGreaterThanOrEqual(4);
            for (const [i, row] of rows.entries()) {
                expect(row.painted.length, `ring ${i}: one needle`).toBe(1);
                expect(row.painted[0]!.width, `ring ${i}: a hairline`).toBe(1);
                expect(Math.abs(row.painted[0]!.dx), `ring ${i}: centred across`).toBeLessThanOrEqual(0.5);
                expect(Math.abs(row.painted[0]!.dy), `ring ${i}: centred down`).toBeLessThanOrEqual(0.5);
                if (touch) expect(row.band, `ring ${i}: glass's hit band is wider than the ring`).toBeGreaterThan(row.ring);
            }
        });
    });
}
