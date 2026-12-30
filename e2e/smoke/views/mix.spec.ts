import { test, expect } from "@playwright/test";
import { setupEnvNoise } from "../fixtures/env-noise";
import { openView, mainPane } from "../fixtures/dock";

/**
 * S.W3-6 / Q10 — the mix convergence flow (the first-principles re-work).
 *
 * The Mix view's bare "renders heading + zero console errors" mount check was
 * folded into the user-view census (walk.spec.ts) at T.W0 W0-CI; this spec now
 * carries only the behavioral convergence gate below.
 *
 * The choreography under test: startMix computes the result synchronously and
 * mounts the result plate GHOSTED (the awaiting well, `[data-mix-target]` —
 * the announced destination the canvas convergence lands on); the canvas
 * timeline is the ONE clock and its completion event — not a parallel
 * setTimeout — inks the plate in. Since FIFTY-THIRD L the narration is paint
 * (pour, fold, settle: `paintStage.ts`), which settles at 1.4 s and is gone
 * by 1.76 s; it was a 0.9 s convergence of soft discs (the §6.2 1.2 s budget
 * was that narration's).
 *
 * Honest assertions vs the REPLACED choreography (enumerated per the Q10
 * commit discipline):
 *   - the generic spinner row ("Gathering…/Mixing…/Revealing…" +
 *     `.animate-spin`) is asserted ABSENT — the animation IS the progress;
 *   - the result must reveal within 2.5s of the click — the retired
 *     choreography could not reveal before its hard-coded 2.9s timer chain,
 *     so this bound both proves the clock-driven settle (plus test-runner
 *     slack) and would catch a regression to timer-driven choreography.
 */
test("mix flow: convergence lands at the result plate within budget", async ({
    page,
}) => {
    const consoleErrors = setupEnvNoise(page);

    await page.goto("/");
    await openView(page, "Mix");

    const main = mainPane(page);

    // Two sources: add the picker's current color twice (a valid mix).
    // ── X-W1 · R2 (SH-8 = PP-2 = A-3 = MX-3 = MSS-2 = MR-2) ─────────────────
    // The add-slot was bound by `getByRole("button", { name: "Add current color
    // to the mix" })`, which can NEVER match. MEASURED at the running app,
    // 2026-09-18: the slot renders `<span aria-hidden="true">` with no
    // `aria-label`, no `role`, `pointer-events: none`, and a forced click adds
    // no source. ROOT: glass-ui 7.0.0's `WatercolorDot` declares
    // `inheritAttrs: false` and renders that span, so the demo's `tag="button"`,
    // `aria-label`, `:disabled` and `@click` are all dropped at the seam. The
    // affordance is DEAD in the shipped product — a live BLOCKER, not a test
    // defect. glass-ui is READ-ONLY and `demo/` is this wave's Triumvirate
    // trigger, so the cure is routed (BH relay + the consumer wave) and the
    // oracle is made honest: it binds the node that exists and asserts the
    // contract that is broken.
    const addSlot = main.locator(".add-slot-ghost").first();
    await expect(addSlot).toBeVisible();
    await expect(
        addSlot,
        "the add-slot must be an OPERABLE control, not an aria-hidden decoration — glass-ui 7.0.0 WatercolorDot drops tag/aria-label/@click (inheritAttrs:false)",
    ).toHaveAttribute("aria-label", /Add current color/, { timeout: 2000 });
    await addSlot.click();
    await addSlot.click();
    await expect(main.locator("[data-mix-source]")).toHaveCount(2);

    // Every target that mounts from here on, in order: which face of the plate
    // it stands in, and whether it can be seen. Read in the page as it mounts:
    // read from the runner, a slow frame let the whole narration pass between
    // the press and the first look, and the look then found the settle's own
    // hand-over (the well on its way out, the inked dot in).
    await page.evaluate(() => {
        const w = window as unknown as { __targets: { face: string; shown: boolean }[] };
        w.__targets = [];
        new MutationObserver((records) => {
            for (const node of records.flatMap((r) => [...r.addedNodes])) {
                if (!(node instanceof Element)) continue;
                const el = node.matches("[data-mix-target]") ? node : node.querySelector("[data-mix-target]");
                if (!el) continue;
                w.__targets.push({
                    face: el.closest(".mix-plate__well") ? "well" : "inked",
                    shown: el.checkVisibility() && el.getBoundingClientRect().width > 0,
                });
            }
        }).observe(document.body, { childList: true, subtree: true });
    });
    const targets = () =>
        page.evaluate(() => (window as unknown as { __targets: { face: string; shown: boolean }[] }).__targets);

    // Fire the mix.
    await main.getByRole("button", { name: "Mix", exact: true }).click();

    // The destination is ANNOUNCED: the result plate mounts ghosted with the
    // awaiting well — the anchor the convergence lands on.
    await expect.poll(async () => (await targets())[0], { timeout: 2000 }).toEqual({ face: "well", shown: true });

    // The spinner grammar is retired: no parallel progress row, ever.
    await expect(main.locator(".animate-spin")).toHaveCount(0);

    // The plate inks in on the canvas clock's settle (1.4s) plus runner
    // slack (2.5s; the retired 2.9s-timer choreography cannot pass this
    // bound).
    await expect(main.getByText(/^oklab\(/).first()).toBeVisible({
        timeout: 2500,
    });
    // One landing: the well, then the inked dot in its place, and one target left.
    expect((await targets()).map((t) => t.face)).toEqual(["well", "inked"]);
    await expect(main.locator("[data-mix-target]")).toHaveCount(1);

    expect(consoleErrors).toEqual([]);
});
