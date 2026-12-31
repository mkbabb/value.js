/**
 * c60s · FIFTY-THIRD N — the colour-space pages, in the served page.
 *
 * Born red on master 561137225, where About had no road, no mixing figure
 * and no code (`[data-road]`, `[data-mix]`, `[data-code]` absent):
 *
 *   1 · every offered space shows its road (rendered formulas and stage
 *       numbers), its figure and its code, and the code prints answers;
 *   2 · the road follows the colour: the screen's bytes are the colour's;
 *   3 · the figure is interactive: a partner and a hue path change the strip
 *       and the code that draws it;
 *   4 · on a phone nothing scrolls the page sideways, and the read text keeps
 *       its floors (16 px lede, 14 px numbers and code).
 */
import { test, expect, type Locator, type Page } from "@playwright/test";
import { setupEnvNoise } from "./fixtures/env-noise";

test.describe.configure({ timeout: 180_000 });

async function about(page: Page, query: string): Promise<Locator> {
    await page.goto(`/#/?${query}`, { waitUntil: "domcontentloaded" });
    const card = page.locator(".about-card");
    await expect(card.locator("[data-space-facts]")).toBeVisible({ timeout: 60_000 });
    return card;
}

const SPACES = [
    "rgb", "hsl", "hsv", "hwb", "lab", "lch", "oklab", "oklch", "xyz", "kelvin",
    "srgb-linear", "display-p3", "a98-rgb", "prophoto-rgb", "rec2020", "ictcp", "jzazbz", "hex",
];

test("every offered space shows its road, its figure and its code", async ({ page }) => {
    setupEnvNoise(page);
    for (const space of SPACES) {
        const card = await about(page, `space=${space}`);
        await expect(card.locator("[data-space-facts]")).toHaveAttribute("data-space-facts", space);
        const road = card.locator(`[data-road][data-road-space="${space}"]`);
        await expect(road).toBeVisible();
        // The road's stages carry numbers; its steps render (KaTeX typesets
        // once the engine is in, whoever asked for it).
        await expect(road.locator(".road-values dd").first()).not.toBeEmpty();
        await road.scrollIntoViewIfNeeded();
        await expect(road.locator(".katex").first()).toBeVisible({ timeout: 20_000 });
        await expect(road.locator('[data-o18="graph-node"]').last()).toContainText(/XYZ|sRGB/);

        await expect(card.locator("[data-mix]")).toBeVisible();
        const code = card.locator("[data-code]");
        await expect(code.locator("[data-code-block]")).toHaveCount(3);
        await expect(code.locator('[data-code-block="make"] pre')).toContainText("// →");
        await expect(code.locator('[data-code-block="make"] pre')).toContainText('from "@mkbabb/value.js/color"');
        for (const button of await code.getByRole("button").all()) {
            await expect(button).toHaveAccessibleName(/^Copy the (code|CSS)$/);
        }
        // One spelling on the page: the title says "color", and so does the rest.
        expect(await card.innerText(), `${space}: "colour" under a "color" title`).not.toMatch(/colour/i);
    }
});

// Written in OKLCh so the picker stays in OKLCh (a typed hex moves it to Hex);
// each spelling lands on the named colour's bytes exactly.
const BLUEVIOLET = "oklch(53.376% 0.25031 301.375)"; // #8a2be2
const BROWN = "oklch(48.061% 0.15966 25.562)"; // #a52a2a

test("the road follows the colour: its last stage is the colour's own bytes", async ({ page }) => {
    setupEnvNoise(page);
    const card = await about(page, `space=oklch&color=${encodeURIComponent(BLUEVIOLET)}`);
    const bytes = card.locator("[data-road] .road-row").last().locator(".road-values dd");
    await expect(bytes).toHaveText(["138", "43", "226"]);
    await expect(card.locator("[data-road-outside]")).toHaveCount(0);

    await page.goto(`/#/?space=oklch&color=${encodeURIComponent(BROWN)}`);
    await expect(bytes).toHaveText(["165", "42", "42"]);

    // A colour outside sRGB says so, and its bytes are clipped.
    await page.goto(`/#/?space=display-p3&color=${encodeURIComponent("color(display-p3 1 0 0)")}`);
    await expect(card.locator("[data-road-outside]")).toBeVisible();
    await expect(card.locator("[data-road-outside]")).toContainText("This color is outside sRGB");
    await expect(bytes).toHaveText(["255", "0", "0"]);
});

test("the mixing figure answers its controls, and the code follows", async ({ page }) => {
    setupEnvNoise(page);
    const card = await about(page, `space=oklch&color=${encodeURIComponent(BROWN)}`);
    const mix = card.locator("[data-mix]");
    // The strip is one band through its 29 samples; its stops are the samples.
    const own = mix.locator('[data-mix-row="own"] .mix-strip');
    const cell = (i: number) =>
        own.evaluate((el, i) => getComputedStyle(el).backgroundImage.match(/rgba?\([^)]*\)/g)?.[i] ?? null, i);
    await mix.scrollIntoViewIfNeeded();

    await mix.getByRole("radio", { name: "Mix toward blue" }).or(mix.getByRole("button", { name: "Mix toward blue" })).click();
    await expect.poll(() => cell(28)).toBe("rgb(0, 0, 255)");
    await expect(card.locator('[data-code-block="mix"] pre')).toContainText("rgb(0, 0, 255)");

    const middle = await cell(14);
    await mix.getByRole("radio", { name: "Hue path: longer" }).or(mix.getByRole("button", { name: "Hue path: longer" })).click();
    await expect.poll(() => cell(14)).not.toBe(middle);
    await expect(card.locator('[data-code-block="mix"] pre')).toContainText('hue: "longer"');
    await expect(card.locator('[data-code-block="css"] pre')).toContainText("in oklch longer hue");
});

for (const space of ["oklch", "ictcp", "kelvin"]) {
    test(`a phone at 390: no sideways scroll, and the floors hold · ${space}`, async ({ browser }) => {
        const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
        try {
            const page = await ctx.newPage();
            setupEnvNoise(page);
            const card = await about(page, `space=${space}`);
            await card.locator("[data-code]").scrollIntoViewIfNeeded();
            await page.waitForTimeout(500);
            const r = await page.evaluate(() => {
                const px = (sel: string) =>
                    [...document.querySelectorAll<HTMLElement>(`.about-card ${sel}`)].map((el) => parseFloat(getComputedStyle(el).fontSize));
                // A copy button never sits over the code it copies.
                const overlaps = [...document.querySelectorAll<HTMLElement>(".about-card [data-code-block]")].filter((block) => {
                    const button = block.querySelector("button")!.getBoundingClientRect();
                    const code = block.querySelector("pre")!.getBoundingClientRect();
                    return button.bottom > code.top && button.top < code.bottom && button.right > code.left && button.left < code.right;
                }).length;
                return {
                    sideways: document.documentElement.scrollWidth - window.innerWidth,
                    lede: px("[data-fact=definition]"),
                    numbers: px(".road-values"),
                    code: px(".code-pre"),
                    overlaps,
                };
            });
            expect(r.sideways, "page scrolls sideways").toBeLessThanOrEqual(0);
            expect(r.overlaps, "a copy button sits over its code").toBe(0);
            expect(Math.min(...r.lede)).toBeGreaterThanOrEqual(16);
            expect(Math.min(...r.numbers)).toBeGreaterThanOrEqual(14);
            expect(Math.min(...r.code)).toBeGreaterThanOrEqual(14);
        } finally {
            await ctx.close();
        }
    });
}

// ─────────────────────────────────────────────────────────────────────────
// c60s repair (the judge's verdict on 83c22950c). Each of these was red on
// that head: the road's rows were dead to the pointer (glass's dock.css
// styles a bare `[data-reserve]` with `pointer-events: none`), the road grew
// under the reader as its formulas typeset on idle, a channel drag rewrote
// the road's numbers and 174 strip colours on every frame with About out of
// sight, and under reduced motion the strip's change and the formulas'
// arrival cut in one frame.
// ─────────────────────────────────────────────────────────────────────────

const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true } as const;
const DESK = { viewport: { width: 1440, height: 900 } } as const;

test("a road formula takes the pointer, and a thumb pans it on a phone", async ({ browser }) => {
    const ctx = await browser.newContext(PHONE);
    try {
        const page = await ctx.newPage();
        setupEnvNoise(page);
        const card = await about(page, "space=ictcp");
        const road = card.locator("[data-road]");
        await road.scrollIntoViewIfNeeded();
        await expect(road.locator(".katex").first()).toBeVisible({ timeout: 30_000 });
        await page.waitForTimeout(500);
        // ICtCp's widest step runs hundreds of pixels past a phone's card.
        const at = await page.evaluate(() => {
            const rows = [...document.querySelectorAll<HTMLElement>(".about-card [data-road] .katex-row")];
            const wide = rows.reduce((a, b) => (b.scrollWidth - b.clientWidth > a.scrollWidth - a.clientWidth ? b : a));
            wide.setAttribute("data-probe-wide", "");
            wide.scrollLeft = 0;
            wide.scrollIntoView({ block: "center" });
            const r = wide.getBoundingClientRect();
            const x = Math.round(r.left + r.width / 2);
            const y = Math.round(r.top + r.height / 2);
            const hit = document.elementFromPoint(x, y);
            return { over: wide.scrollWidth - wide.clientWidth, x, y, inside: !!hit && wide.contains(hit) };
        });
        expect(at.over, "the widest road step overflows a phone's card").toBeGreaterThan(100);
        expect(at.inside, "a press on the formula lands on the formula").toBe(true);
        const cdp = await ctx.newCDPSession(page);
        await cdp.send("Input.synthesizeScrollGesture", {
            x: at.x,
            y: at.y,
            xDistance: -160,
            yDistance: 0,
            gestureSourceType: "touch",
            speed: 600,
            preventFling: true,
        });
        await expect
            .poll(() => page.locator("[data-probe-wide]").evaluate((el) => el.scrollLeft), { timeout: 3_000 })
            .toBeGreaterThan(60);
    } finally {
        await ctx.close();
    }
});

/** Each animation frame, where the Mixing section sits in the card, counted only while it is seen. */
function recordMixTop() {
    const w = window as unknown as { __tops: { t: number; top: number }[]; __topsOn: boolean };
    w.__tops = [];
    w.__topsOn = true;
    const opacity = (el: Element | null) => {
        let o = 1;
        for (let e = el; e; e = e.parentElement) o *= parseFloat(getComputedStyle(e).opacity);
        return o;
    };
    const step = () => {
        const card = document.querySelector(".about-card");
        const mix = card?.querySelector("[data-mix-section]");
        if (card && mix && opacity(mix) > 0.01) {
            const top = Math.round(mix.getBoundingClientRect().top - card.getBoundingClientRect().top);
            const last = w.__tops[w.__tops.length - 1];
            if (!last || last.top !== top) w.__tops.push({ t: Math.round(performance.now()), top });
        }
        if (w.__topsOn) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
}

test("nothing under Step by step moves once it shows, on arrival at a desk", async ({ browser }) => {
    const ctx = await browser.newContext(DESK);
    try {
        const page = await ctx.newPage();
        setupEnvNoise(page);
        await page.addInitScript(recordMixTop);
        const card = await about(page, "space=oklch");
        // At a desk the road stands beside the picker, in view on arrival.
        await expect(card.locator("[data-road] .katex").first()).toBeVisible({ timeout: 30_000 });
        await expect(card.locator("[data-guide-section] .markdown-body")).toBeVisible({ timeout: 30_000 });
        await page.waitForTimeout(2_500);
        const arrive = await page.evaluate(() => (window as unknown as { __tops: { t: number; top: number }[] }).__tops);
        expect(arrive.length, `the Mixing section moved after it showed: ${JSON.stringify(arrive)}`).toBe(1);
    } finally {
        await ctx.close();
    }
});

test("a space change by About's own select lands in one step", async ({ browser }) => {
    const ctx = await browser.newContext(DESK);
    try {
        const page = await ctx.newPage();
        setupEnvNoise(page);
        await page.addInitScript(recordMixTop);
        const card = await about(page, "space=oklch");
        await expect(card.locator("[data-road] .katex").first()).toBeVisible({ timeout: 30_000 });
        await expect(card.locator("[data-guide-section] .markdown-body")).toBeVisible({ timeout: 30_000 });
        await page.waitForTimeout(1_500);
        await card.evaluate((el) => el.querySelector(".pane-scroll-fade")?.scrollTo(0, 0));
        await card.getByRole("combobox", { name: "Select color space" }).click();
        const option = page.getByRole("option", { name: "Lab", exact: true });
        await expect(option).toBeVisible();
        await page.waitForTimeout(400);
        await page.evaluate(() => ((window as unknown as { __tops: unknown[] }).__tops = []));
        await option.click();
        await expect(card.locator("[data-space-facts]")).toHaveAttribute("data-space-facts", "lab");
        await page.waitForTimeout(2_500);
        const change = await page.evaluate(() => (window as unknown as { __tops: { t: number; top: number }[] }).__tops);
        // The frame before the press, then the new space's: two places at most.
        expect(change.length, `a space change moved the Mixing section more than once: ${JSON.stringify(change)}`).toBeLessThanOrEqual(2);
    } finally {
        await ctx.close();
    }
});

// c19: a new space goes out, then in. On 1b2172677 the old body left in one
// frame: the facts were swapped at full strength in the frame the space
// changed, and the worked sections cut to nothing before fading in.

interface Swap {
    done: boolean;
    swapped: number | null;
    factsAt: number | null;
    companionAt: number | null;
    /** Each frame: the space the body holds, its two parts' strength, and the old body's look over it. */
    frames: { t: number; space: string | null; facts: number; companion: number; ghost: number }[];
}

/**
 * Watch About's body across a space change: the moment the facts take the
 * new space and how strong the body stands then (opacity under every
 * ancestor), and each frame's space and strength until the test is done.
 * c19 round 2: while the old body's look stands over the body (its copy,
 * `[data-about-ghost]`), that look is what the reader sees of the old space,
 * and its strength is read with the body's. Each frame is read after
 * every frame callback and the layout, just before it paints (a resize
 * observer on a box the frame resizes), so what is read is what it shows.
 */
function watchSwap() {
    const card = document.querySelector(".about-card")!;
    const facts = card.querySelector<HTMLElement>("[data-space-facts]")!;
    const companion = card.querySelector<HTMLElement>(".about-companion")!;
    const was = facts.getAttribute("data-space-facts");
    const strength = (el: Element) => {
        let o = 1;
        for (let e: Element | null = el; e; e = e.parentElement) o *= parseFloat(getComputedStyle(e).opacity);
        return o;
    };
    const rec: Swap = { done: false, swapped: null, factsAt: null, companionAt: null, frames: [] };
    (window as unknown as { __swap: Swap }).__swap = rec;
    new MutationObserver(() => {
        if (rec.swapped !== null || facts.getAttribute("data-space-facts") === was) return;
        rec.swapped = performance.now();
        rec.factsAt = strength(facts);
        rec.companionAt = strength(companion);
    }).observe(facts, { attributes: true, attributeFilter: ["data-space-facts"] });
    const t0 = performance.now();
    const box = document.body.appendChild(document.createElement("div"));
    box.style.cssText = "position:fixed;inset:0 auto auto 0;width:1px;height:1px;visibility:hidden";
    let odd = false;
    new ResizeObserver(() => {
        const ghost = card.querySelector("[data-about-ghost]");
        rec.frames.push({
            t: Math.round(performance.now() - t0),
            space: facts.getAttribute("data-space-facts"),
            facts: strength(facts),
            companion: strength(companion),
            ghost: ghost ? strength(ghost) : 0,
        });
    }).observe(box);
    const frame = () => {
        odd = !odd;
        box.style.width = odd ? "2px" : "1px";
        if (!rec.done) requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
}

/** Open About's select at a desk, start `watchSwap`, choose Lab, and read every frame until Lab stands whole. */
async function chooseLab(page: Page, card: Locator): Promise<Swap> {
    await expect(card.locator("[data-road] .katex").first()).toBeVisible({ timeout: 30_000 });
    await expect(card.locator("[data-guide-section] .markdown-body")).toBeVisible({ timeout: 30_000 });
    await page.waitForTimeout(1_500);
    await card.getByRole("combobox", { name: "Select color space" }).click();
    const option = page.getByRole("option", { name: "Lab", exact: true });
    await expect(option).toBeVisible();
    await page.waitForTimeout(400);
    await page.evaluate(watchSwap);
    await option.click();
    await expect(card.locator("[data-space-facts]")).toHaveAttribute("data-space-facts", "lab");
    // Until a frame paints the new space whole (this machine's headless
    // frames can be far apart), then stop recording.
    await page.waitForFunction(() => {
        const last = (window as unknown as { __swap: Swap }).__swap.frames.at(-1);
        return last?.space === "lab" && last.facts === 1 && last.companion === 1 && last.ghost === 0;
    }, null, { timeout: 20_000 });
    return page.evaluate(() => {
        const swap = (window as unknown as { __swap: Swap }).__swap;
        swap.done = true;
        return swap;
    });
}

for (const reducedMotion of ["no-preference", "reduce"] as const) {
    test(`a new space goes out, then in: the old body has left before the new one shows (desk, ${reducedMotion})`, async ({ browser }) => {
        const ctx = await browser.newContext({ ...DESK, reducedMotion });
        try {
            const page = await ctx.newPage();
            setupEnvNoise(page);
            const errors: string[] = [];
            page.on("pageerror", (e) => errors.push(String(e)));
            const card = await about(page, "space=oklch");
            const rec = await chooseLab(page, card);
            const seen = JSON.stringify(rec);
            expect(rec.swapped, "the facts took the new space").not.toBeNull();
            expect(rec.factsAt, `the facts took the new space while the old stood at ${rec.factsAt}: ${seen}`).toBeLessThanOrEqual(0.05);
            expect(rec.companionAt, `the worked sections took the new space while the old stood at ${rec.companionAt}: ${seen}`).toBeLessThanOrEqual(0.05);
            const first = rec.frames.find((f) => f.space === "lab");
            expect(first, `a frame painted the new space: ${seen}`).toBeDefined();
            expect(Math.max(first!.facts, first!.companion), `the new space's first frame comes in from nothing: ${seen}`).toBeLessThanOrEqual(0.1);
            // c19 round 2: the old body's look and the new body are never
            // seen together, and the new body's first frame seen is the
            // start of a fade (no leg lands two fifths of its travel in one
            // frame, motion canon P0a).
            const both = rec.frames.filter((f) => f.ghost > 0.05 && Math.max(f.facts, f.companion) > 0.05);
            expect(both, `frames showing the old space's look over the new body: ${seen}`).toEqual([]);
            const firstSeen = rec.frames.find((f) => f.space === "lab" && f.ghost === 0 && Math.max(f.facts, f.companion) > 0);
            expect(firstSeen, `a frame showed the new space: ${seen}`).toBeDefined();
            expect(Math.max(firstSeen!.facts, firstSeen!.companion), `the new body's first frame seen: ${seen}`).toBeLessThanOrEqual(0.4);
            expect(errors, "page errors across the change").toEqual([]);
        } finally {
            await ctx.close();
        }
    });
}

// c19 round 2 (the judge on 4ff5f93aa): between the out and the in the card
// stood bare. The old body faded out, then one frame laid the whole new space
// out while the card showed only its ground, then the new body faded in: by
// About's select at a desk, under a tenth of its strength for a median of
// 102 ms (six frames), and under reduced motion too. Red on 4ff5f93aa.
for (const reducedMotion of ["no-preference", "reduce"] as const) {
    test(`a space change by About's select never leaves the card bare for more than two frames (desk, ${reducedMotion})`, async ({ browser }) => {
        const ctx = await browser.newContext({ ...DESK, reducedMotion });
        try {
            const page = await ctx.newPage();
            setupEnvNoise(page);
            const card = await about(page, "space=oklch");
            const rec = await chooseLab(page, card);
            // What the reader sees of the body each frame: the old look while
            // it stands, else the body itself.
            const seenAt = rec.frames.map((f) => ({ t: f.t, seen: +Math.max(f.ghost, f.facts, f.companion).toFixed(3) }));
            const began = seenAt.findIndex((f) => f.seen < 0.98);
            expect(began, `the body left for the change: ${JSON.stringify(seenAt)}`).toBeGreaterThanOrEqual(0);
            let longest: typeof seenAt = [];
            let current: typeof seenAt = [];
            for (const f of seenAt.slice(began)) {
                current = f.seen < 0.1 ? [...current, f] : [];
                if (current.length > longest.length) longest = current;
            }
            expect(longest.length, `frames in a row with the card's body under a tenth of its strength: ${JSON.stringify(longest)} of ${JSON.stringify(seenAt.slice(began))}`).toBeLessThanOrEqual(2);
            // However far apart the frames fall: no frame shows the card with
            // nothing on it (the old look gone and the new body not yet begun).
            const bare = seenAt.slice(began).filter((f) => f.seen < 0.02);
            expect(bare, `frames with nothing on the card: ${JSON.stringify(seenAt.slice(began))}`).toEqual([]);
        } finally {
            await ctx.close();
        }
    });
}

// c19: ICtCp and Jzazbz, chosen in About's select, snapped back to OKLCh about
// 300 ms later (on production too). The address sync's own write came back to
// it as news: it re-committed the colour from its CSS spelling (`oklch(...)`,
// CSS cannot spell either space), and the picker re-parsed that text into
// OKLCh. Red on 1b2172677.
test("ICtCp and Jzazbz chosen in About's select stay chosen (desk)", async ({ browser }) => {
    const ctx = await browser.newContext(DESK);
    try {
        const page = await ctx.newPage();
        setupEnvNoise(page);
        const card = await about(page, "space=oklch");
        await expect(card.locator("[data-road] .katex").first()).toBeVisible({ timeout: 30_000 });
        const facts = card.locator("[data-space-facts]");
        for (const [label, id] of [["ICtCp", "ictcp"], ["Jzazbz", "jzazbz"]] as const) {
            await card.getByRole("combobox", { name: "Select color space" }).click();
            const option = page.getByRole("option", { name: label, exact: true });
            await expect(option).toBeVisible();
            await option.click();
            await expect(facts).toHaveAttribute("data-space-facts", id);
            // Well after the address has taken the choice (a 300 ms debounce)
            // and its write has come back, the choice still stands.
            await page.waitForTimeout(1_500);
            expect(new URL(page.url().replace("/#/", "/")).searchParams.get("space"), "the address took the choice").toBe(id);
            expect(await facts.getAttribute("data-space-facts"), `${label} was chosen and the page went back to another space`).toBe(id);
            await expect(card.getByRole("combobox", { name: "Select color space" })).toContainText(label);
        }
    } finally {
        await ctx.close();
    }
});

// c19 (the judge on dfced4b94): a space change by URL with the reader in the
// middle of the card moved the section being read by the new space's lengths
// above it (390: the Mixing section 272 px, the guide 433 px and back). Red on
// dfced4b94; the section the reader is in now holds its place in every frame.

/**
 * Put `sel`'s top `at` of the way down the reader's view (the card's port, or
 * the page), record where it sits in every painted frame (a task posted from
 * a frame's rAF runs once that frame has laid out and painted), and resolve
 * once it has stood still for 30 frames: the page has come to rest.
 */
function placeReader([sel, at]: readonly [string, number]): Promise<void> {
    const el = document.querySelector<HTMLElement>(`.about-card ${sel}`)!;
    let port: HTMLElement | null = null;
    for (let e = el.parentElement; e && e !== document.body; e = e.parentElement) {
        if (/(auto|scroll)/.test(getComputedStyle(e).overflowY) && e.scrollHeight > e.clientHeight + 1) {
            port = e;
            break;
        }
    }
    const viewTop = () => (port ? port.getBoundingClientRect().top + port.clientTop : 0);
    const height = port ? port.clientHeight : innerHeight;
    const dy = el.getBoundingClientRect().top - viewTop() - height * at;
    if (port) port.scrollTo({ top: port.scrollTop + dy, behavior: "instant" });
    else scrollTo({ top: scrollY + dy, behavior: "instant" });
    const w = window as unknown as { __place: { top: number; space: string | null }[]; __placeOn: boolean };
    w.__place = [];
    w.__placeOn = true;
    const channel = new MessageChannel();
    channel.port1.onmessage = () => {
        w.__place.push({
            top: Math.round((el.getBoundingClientRect().top - viewTop()) * 10) / 10,
            space: document.querySelector(".about-card [data-space-facts]")!.getAttribute("data-space-facts"),
        });
    };
    const step = () => {
        if (!w.__placeOn) return;
        channel.port2.postMessage(0);
        requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
    const t0 = performance.now();
    return new Promise<void>((resolve, reject) => {
        const rest = () => {
            const last = w.__place.slice(-30);
            if (last.length === 30 && last.every((p) => Math.abs(p.top - last[0]!.top) < 1)) return resolve();
            if (performance.now() - t0 > 15_000) return reject(new Error(`the page never came to rest: ${JSON.stringify(last)}`));
            setTimeout(rest, 50);
        };
        rest();
    });
}

for (const [cell, context, sel, at] of [
    ["390", PHONE, "[data-mix-section]", 0.25],
    ["390", PHONE, "[data-guide-section]", 0.25],
    ["1440", DESK, "[data-code-section]", 0.25],
    // The guide's heading over the view's top: the card scrolled to its end.
    ["1440", DESK, "[data-guide-section]", -1],
] as const) {
    test(`a space change by URL keeps the reader's place mid-card · ${cell} · ${sel}`, async ({ browser }) => {
        const ctx = await browser.newContext(context);
        try {
            const page = await ctx.newPage();
            setupEnvNoise(page);
            const card = await about(page, "space=oklch");
            await expect(card.locator(".about-companion:not([data-veiled])")).toBeAttached({ timeout: 30_000 });
            await expect(card.locator("[data-guide-section] .markdown-body")).toBeVisible({ timeout: 30_000 });
            await page.waitForTimeout(1_000);
            await page.evaluate(placeReader, [sel, at] as const);
            await page.evaluate(() => {
                const w = window as unknown as { __shift: number; __shifted: string[] };
                w.__shift = 0;
                w.__shifted = [];
                const since = performance.now();
                new PerformanceObserver((list) => {
                    for (const e of list.getEntries()) {
                        const shift = e as PerformanceEntry & { value: number; sources: { node: Element | null; previousRect: DOMRect; currentRect: DOMRect }[] };
                        w.__shift += shift.value;
                        w.__shifted.push(`${shift.value.toFixed(3)} at ${Math.round(e.startTime - since)} ms: ${shift.sources.map((s) => `${s.node?.getAttributeNames().find((n) => n.startsWith("data-") && !n.startsWith("data-v-")) ?? s.node?.className ?? "gone"} ${Math.round(s.previousRect.y)} to ${Math.round(s.currentRect.y)}`).join(", ")}`);
                    }
                }).observe({ type: "layout-shift" });
                location.hash = "#/?space=kelvin";
            });
            await expect(card.locator("[data-space-facts]")).toHaveAttribute("data-space-facts", "kelvin");
            await page.waitForTimeout(2_000);
            // A slow machine's frames can be far apart: at least ten are read.
            await page.waitForFunction(
                () => (window as unknown as { __place: { space: string | null }[] }).__place.filter((p) => p.space === "kelvin").length >= 10,
                null,
                { timeout: 30_000 },
            );
            const place = await page.evaluate(() => {
                const w = window as unknown as { __place: { top: number; space: string | null }[]; __placeOn: boolean };
                w.__placeOn = false;
                return w.__place;
            });
            // The reader's place is the last frame painted before the change.
            const before = place.filter((p) => p.space === "oklch").at(-1)!;
            const after = place.filter((p) => p.space === "kelvin");
            expect(after.length, "frames painted after the change").toBeGreaterThan(2);
            // Under a pixel is the scroll offset's own rounding, not a move.
            const moved = after.filter((p) => Math.abs(p.top - before.top) >= 1);
            expect(moved, `the section under the reader moved from ${before.top}: ${JSON.stringify(moved.slice(0, 6))}`).toEqual([]);
            // The browser agrees. On ee9e50ea5, 0.098 on a phone with the reader
            // in the guide (the picker's shorter plate was taken a step late) and
            // 0.041 at a desk with the card scrolled to its end. The desk's
            // dock scores 0.005 of its own.
            const { shift, shifted } = await page.evaluate(() => {
                const w = window as unknown as { __shift: number; __shifted: string[] };
                return { shift: w.__shift, shifted: w.__shifted };
            });
            expect(shift, `layout shift across the change: ${shifted.join(" | ")}`).toBeLessThan(0.01);
        } finally {
            await ctx.close();
        }
    });
}

// c19 repair (the judge on 72e75034a): with a section's heading scrolled near
// the top, the way one reads a section, the hold kept the next section still
// (its top stood nearer the third-of-the-view line) and the section being
// read moved by its own change in length: Mixing a tenth down, Kelvin to
// ICtCp, moved 75 px at a desk and 198 px on a phone. Red on 72e75034a.
for (const [cell, context] of [
    ["1440", DESK],
    ["390", PHONE],
] as const) {
    test(`a section whose heading is near the top keeps its place across a space change · ${cell}`, async ({ browser }) => {
        const ctx = await browser.newContext(context);
        try {
            const page = await ctx.newPage();
            setupEnvNoise(page);
            const card = await about(page, "space=kelvin");
            await expect(card.locator(".about-companion:not([data-veiled])")).toBeAttached({ timeout: 30_000 });
            await expect(card.locator("[data-guide-section] .markdown-body")).toBeVisible({ timeout: 30_000 });
            await page.waitForTimeout(1_000);
            await page.evaluate(placeReader, ["[data-mix-section]", 0.1] as const);
            await page.evaluate(() => {
                location.hash = "#/?space=ictcp";
            });
            await expect(card.locator("[data-space-facts]")).toHaveAttribute("data-space-facts", "ictcp");
            await page.waitForTimeout(2_000);
            const place = await page.evaluate(() => {
                const w = window as unknown as { __place: { top: number; space: string | null }[]; __placeOn: boolean };
                w.__placeOn = false;
                return w.__place;
            });
            const before = place.filter((p) => p.space === "kelvin").at(-1)!;
            const after = place.filter((p) => p.space === "ictcp");
            expect(after.length, "frames painted after the change").toBeGreaterThan(2);
            const moved = after.filter((p) => Math.abs(p.top - before.top) >= 1);
            expect(moved, `Mixing, being read, moved from ${before.top}: ${JSON.stringify(moved.slice(0, 6))}`).toEqual([]);
        } finally {
            await ctx.close();
        }
    });
}

// c19 repair (the judge on 72e75034a: the new space's guide was fetched only
// when it mounted, after the old body had left, and laid the card out again
// under the in). The next space's guide is fetched while the old body fades,
// so its text is drawn with the rest of the new space. Red on 72e75034a.
test("a space change fetches the new space's guide while the old body is still leaving (desk)", async ({ browser }) => {
    const ctx = await browser.newContext(DESK);
    try {
        const page = await ctx.newPage();
        setupEnvNoise(page);
        // Every request is kept: a dev boot alone fetches past the browser's
        // default of 250 entries.
        await page.addInitScript(() => performance.setResourceTimingBufferSize(100_000));
        const card = await about(page, "space=oklch");
        await expect(card.locator(".about-companion:not([data-veiled])")).toBeAttached({ timeout: 30_000 });
        await expect(card.locator("[data-guide-section] .markdown-body")).toBeVisible({ timeout: 30_000 });
        await page.waitForTimeout(1_000);
        await page.evaluate(() => {
            const facts = document.querySelector(".about-card [data-space-facts]")!;
            const w = window as unknown as { __swapAt: number | null };
            w.__swapAt = null;
            new MutationObserver((_, observer) => {
                if (facts.getAttribute("data-space-facts") !== "kelvin") return;
                w.__swapAt = performance.now();
                observer.disconnect();
            }).observe(facts, { attributes: true, attributeFilter: ["data-space-facts"] });
            location.hash = "#/?space=kelvin";
        });
        await expect(card.locator("[data-space-facts]")).toHaveAttribute("data-space-facts", "kelvin");
        await expect(card.locator("[data-guide-section] .markdown-body")).toBeVisible({ timeout: 30_000 });
        const { swapAt, guide } = await page.evaluate(() => ({
            swapAt: (window as unknown as { __swapAt: number | null }).__swapAt,
            guide: performance
                .getEntriesByType("resource")
                .filter((e) => e.name.includes("/docs/kelvin.md"))
                .map((e) => Math.round(e.startTime))[0],
        }));
        expect(swapAt, "the facts took Kelvin").not.toBeNull();
        expect(guide, "Kelvin's guide was fetched").toBeDefined();
        expect(guide!, `Kelvin's guide was fetched at ${guide} ms, after the new space showed at ${Math.round(swapAt!)} ms`).toBeLessThan(swapAt!);
    } finally {
        await ctx.close();
    }
});

// c19: a second space change while the first one's colour change still
// glides, with the road out of sight. Through a glide the road holds the
// colour it last showed, and it walked the new space with it: on dfced4b94 a
// Kelvin colour's one channel read as OKLCh's three, the road threw, and
// About went blank.
test("a second space change inside the first one's glide leaves About whole (desk)", async ({ browser }) => {
    const ctx = await browser.newContext(DESK);
    try {
        const page = await ctx.newPage();
        setupEnvNoise(page);
        const failures: string[] = [];
        page.on("pageerror", (e) => failures.push(String(e)));
        page.on("console", (m) => {
            if (m.type() === "error" && /unhandled failure/.test(m.text())) failures.push(m.text().slice(0, 300));
        });
        const card = await about(page, "space=oklch");
        await expect(card.locator(".about-companion:not([data-veiled])")).toBeAttached({ timeout: 30_000 });
        await page.waitForTimeout(1_000);
        const numbers = card.locator('[data-road][data-road-space="oklch"] .road-values dd');
        const count = await numbers.count();
        expect(count, "OKLCh's road prints its numbers").toBeGreaterThan(6);
        await card.locator("[data-code-section]").evaluate((el) => el.scrollIntoView({ block: "start" }));
        await page.waitForTimeout(600);
        // Kelvin carries the colour onto its locus, which glides; within the
        // glide, back to OKLCh.
        await page.evaluate(() => {
            location.hash = "#/?space=kelvin";
            setTimeout(() => (location.hash = "#/?space=oklch"), 300);
        });
        await page.waitForTimeout(1_500);
        expect(failures, "About threw on the second change").toEqual([]);
        await expect(card.locator("[data-space-facts]")).toHaveAttribute("data-space-facts", "oklch");
        await expect(numbers).toHaveCount(count);
    } finally {
        await ctx.close();
    }
});

/** Count what changes inside the companion's sections (road, mixing, code) until read. */
function watchCompanion() {
    const w = window as unknown as { __muts: number; __styled: Set<Element>; __rootStyled: number; __mo?: MutationObserver };
    w.__muts = 0;
    w.__styled = new Set();
    w.__rootStyled = 0;
    w.__mo?.disconnect();
    w.__mo = new MutationObserver((records) => {
        for (const r of records) {
            w.__muts++;
            if (r.type === "attributes" && r.attributeName === "style") {
                w.__styled.add(r.target as Element);
                if ((r.target as Element).matches("[data-road], [data-mix], [data-code]")) w.__rootStyled++;
            }
        }
    });
    for (const el of document.querySelectorAll(".about-card [data-road-section], .about-card [data-mix-section], .about-card [data-code-section]")) {
        w.__mo.observe(el, { subtree: true, attributes: true, characterData: true, childList: true });
    }
}

/** Drag the L rail out and back with the pointer held; `step` runs after each move, `held` before the release. */
async function dragL(page: Page, steps: number, hooks: { step?: (i: number) => Promise<void>; held?: () => Promise<void> } = {}) {
    const slider = page.getByRole("slider", { name: "L channel" }).first();
    const box = (await slider.boundingBox())!;
    const y = box.y + box.height / 2;
    await page.mouse.move(box.x + box.width * 0.5, y);
    await page.mouse.down();
    for (let i = 0; i < steps; i++) {
        await page.mouse.move(box.x + box.width * (0.5 - 0.3 * Math.sin((i / steps) * Math.PI * 2 + 0.4)), y);
        await page.waitForTimeout(25);
        await hooks.step?.(i);
    }
    await hooks.held?.();
    await page.mouse.up();
}

test("a channel drag leaves an About out of sight untouched until the drag ends (phone)", async ({ browser }) => {
    const ctx = await browser.newContext(PHONE);
    try {
        const page = await ctx.newPage();
        setupEnvNoise(page);
        const card = await about(page, "space=oklch");
        await expect(card.locator("[data-road] .katex").first()).toBeAttached({ timeout: 30_000 });
        await page.waitForTimeout(1_500);
        await page.evaluate(() => scrollTo(0, 0));
        await page.waitForTimeout(600);
        const below = await card.locator("[data-road-section]").evaluate((el) => el.getBoundingClientRect().top - innerHeight);
        expect(below, "About sits under the picker, out of sight").toBeGreaterThan(0);
        const bytes = () => card.locator("[data-road] .road-row").last().locator(".road-values dd").allTextContents();
        const before = await bytes();
        await page.evaluate(watchCompanion);
        let during = -1;
        await dragL(page, 24, {
            held: async () => {
                during = await page.evaluate(() => (window as unknown as { __muts: number }).__muts);
            },
        });
        expect(during, "nothing in the unseen road, strip or code changed while the drag ran").toBe(0);
        // Released, it takes the colour the drag left.
        await expect.poll(bytes, { timeout: 3_000 }).not.toEqual(before);
    } finally {
        await ctx.close();
    }
});

test("a channel drag in view: the road's numbers follow, and a strip costs one write a frame (desk)", async ({ browser }) => {
    const ctx = await browser.newContext(DESK);
    try {
        const page = await ctx.newPage();
        setupEnvNoise(page);
        const card = await about(page, "space=oklch");
        const road = card.locator("[data-road]");
        await expect(road.locator(".katex").first()).toBeVisible({ timeout: 30_000 });
        await page.waitForTimeout(1_500);

        // The road beside the picker follows the drag, and its accent holds:
        // the section's own style is never rewritten mid-drag.
        await road.evaluate((el) => el.scrollIntoView({ block: "start" }));
        await page.waitForTimeout(300);
        const linear = () => road.locator(".road-row").nth(1).locator(".road-values dd").first().textContent();
        const seen = new Set<string | null>();
        await page.evaluate(watchCompanion);
        let rootStyled = -1;
        await dragL(page, 16, {
            step: async (i) => {
                if (i % 4 === 3) seen.add(await linear());
            },
            held: async () => {
                rootStyled = await page.evaluate(() => (window as unknown as { __rootStyled: number }).__rootStyled);
            },
        });
        expect(rootStyled, "a section's own style rewritten mid-drag (it re-styles every formula under it)").toBe(0);
        expect(seen.size, `the road's numbers follow the drag while it is seen: ${[...seen].join(", ")}`).toBeGreaterThan(1);

        // The strips in view follow too, at one style write per strip a frame.
        const mix = card.locator("[data-mix]");
        await mix.evaluate((el) => el.scrollIntoView({ block: "center" }));
        await page.waitForTimeout(300);
        await page.evaluate(watchCompanion);
        await dragL(page, 16);
        const styled = await page.evaluate(() =>
            [...(window as unknown as { __styled: Set<Element> }).__styled]
                .filter((el) => el.closest("[data-mix]"))
                .map((el) => el.className),
        );
        // The two strips and the opposite partner's dot; nothing per cell.
        expect(styled.length, `elements restyled in the Mixing figure: ${styled.join(" | ")}`).toBeLessThanOrEqual(3);
        expect(styled.length, "the seen strips follow the drag").toBeGreaterThan(0);
    } finally {
        await ctx.close();
    }
});

/**
 * What the eye sees of `selector` each frame, from before `act` until well
 * after it: every layer's opacity and paint, under its ancestors' opacity.
 * Returns how many distinct frames there were.
 */
async function framesAcross(page: Page, selector: string, act: () => Promise<void>): Promise<number> {
    await page.evaluate((selector) => {
        const w = window as unknown as { __seen: Set<string>; __sampling: boolean };
        w.__seen = new Set();
        w.__sampling = true;
        const read = () => {
            const root = document.querySelector(selector);
            if (root) {
                let o = 1;
                for (let e = root.parentElement; e; e = e.parentElement) o *= parseFloat(getComputedStyle(e).opacity);
                const layers = [root, ...root.querySelectorAll("*")].map((el) => {
                    const cs = getComputedStyle(el);
                    return `${cs.opacity}|${cs.backgroundColor}|${cs.backgroundImage}`;
                });
                w.__seen.add(`${o.toFixed(3)}#${layers.join(",")}`);
            }
            if (w.__sampling) requestAnimationFrame(read);
        };
        requestAnimationFrame(read);
    }, selector);
    await page.waitForTimeout(150);
    await act();
    await page.waitForTimeout(800);
    return page.evaluate(() => {
        const w = window as unknown as { __seen: Set<string>; __sampling: boolean };
        w.__sampling = false;
        return w.__seen.size;
    });
}

test("under reduced motion a new mixing partner fades the strip, never cuts it", async ({ browser }) => {
    const ctx = await browser.newContext({ ...DESK, reducedMotion: "reduce" });
    try {
        const page = await ctx.newPage();
        setupEnvNoise(page);
        const card = await about(page, `space=oklch&color=${encodeURIComponent(BROWN)}`);
        await expect(card.locator("[data-road] .katex").first()).toBeVisible({ timeout: 30_000 });
        const mix = card.locator("[data-mix]");
        await mix.evaluate((el) => el.scrollIntoView({ block: "center" }));
        await page.waitForTimeout(800);
        const press = mix.getByRole("radio", { name: "Mix toward blue" }).or(mix.getByRole("button", { name: "Mix toward blue" }));
        const strip = await framesAcross(page, '.about-card [data-mix-row="own"] .mix-strip', () => press.click());
        expect(strip, "distinct frames of the strip across a partner change").toBeGreaterThanOrEqual(4);
    } finally {
        await ctx.close();
    }
});

test("under reduced motion a new space's formulas fade in, never cut in", async ({ browser }) => {
    const ctx = await browser.newContext({ ...DESK, reducedMotion: "reduce" });
    try {
        const page = await ctx.newPage();
        setupEnvNoise(page);
        const card = await about(page, "space=oklch");
        await expect(card.locator("[data-road] .katex").first()).toBeVisible({ timeout: 30_000 });
        await page.waitForTimeout(1_500);
        await card.evaluate((el) => el.querySelector(".pane-scroll-fade")?.scrollTo(0, 0));
        await card.getByRole("combobox", { name: "Select color space" }).click();
        const option = page.getByRole("option", { name: "Lab", exact: true });
        await expect(option).toBeVisible();
        await page.waitForTimeout(400);
        const formula = await framesAcross(page, ".about-card [data-road] .katex", () => option.click());
        expect(formula, "distinct frames of the road's first formula across a space change").toBeGreaterThanOrEqual(4);
    } finally {
        await ctx.close();
    }
});
