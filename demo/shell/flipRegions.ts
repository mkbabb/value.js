// flipRegions — the scene's regions settle with their cards (demo/DESIGN.md
// §5.7, G3 + G6). A region that MOVES (a stacked row reflowing under a new
// stage height, a reorder) translates from where it was drawn to where it now
// lies. First is read as DRAWN (a travel still in flight is the start of the
// next), so A → B → C retargets from the live pose. Only the wrapper is
// written, and nothing it writes outlives its travel: a cached pane never
// carries a FLIP away with it.
//
// ONE READ, ONE WRITE (owner's FORTIETH order, B: "per-page performance and
// transitions are very slow"). The commit reads every region once before the
// mutate and once after it, and writes only after the second read. Before, the
// writes and reads were interleaved per region (a transition reset, a rect, a
// forced restart, the plate's computed `clip-path`), which forced 110-453 ms of
// style and layout inside the commit on a 4x phone. The travel runs on the Web
// Animations API: nothing has to be restarted by a forced reflow, it lands on
// the compositor (`translate`), and a newer commit cancels it and starts from
// the pose it had reached. A region that WIDENS is not opened by a clip any
// more: the dealt card arrives at its width, and the stage keeps one width
// across the picker routes (shell.css, the FORTIETH A).
//
// o1111 (the 390 view swap) — ONLY THE CARD THAT STAYS TRAVELS. A region that
// is dealing a new card does not move: its riser comes up from under the deck
// where it now lies, and its leaver is flung from where it was drawn (`pin`
// below). The picker is the one card in motion; it paints above the deck
// (`.pane-wrapper--stage` holds z 1, shell.css), so it slides off the new card
// and uncovers it. The move takes 0.28 s times the tempo on a symmetric ease
// (its own length, never a glass spring's settle): it starts and lands at rest
// with no overshoot (a spring's overshoot carried a ~600 px reorder ~24 px into
// the dock band, o1109c), and its peak speed is ~1.6x its mean (o1110 D3).
//
// ONE PASS PER PAGE CHANGE (owner, 2026-12-31: "transitions between pages is
// slow and laggy"). A page change commits up to three times: the stage's pane,
// the companion's, and the row's region set, which follows the stage. Each ran
// its own pair of reads, so the page was laid out once per commit. Commits
// that arrive before the read that ends the pass join it: the page is read
// once before the first and once after the last.
import { nextTick } from "vue";

// the sine ease-in-out: peak speed pi/2 of the mean
const EASE = "cubic-bezier(0.37, 0, 0.63, 1)";
// A leaver that is swapped out mid-leave never reports its own end; past the
// move and any leave its pin is released regardless.
const SETTLED_MS = 500;

const travels = new WeakMap<HTMLElement, Animation>();
const pins = new WeakMap<HTMLElement, { n: number; cards: HTMLElement[] }>();

/** The move's length before the tempo. */
const MOVE_MS = 280;

let panelMs = 0;
/** The move's clock in ms: `MOVE_MS` times glass's tempo, read once. */
function panelClock(el: Element): number {
    if (panelMs > 0) return panelMs;
    const tempo = parseFloat(getComputedStyle(el).getPropertyValue("--motion-tempo"));
    panelMs = MOVE_MS * (Number.isFinite(tempo) ? tempo : 1);
    return panelMs;
}

/**
 * Hold a dealing region's leaver where it was drawn for the length of its
 * leave. The offset is written on the leaving card itself, as its own
 * `translate` (the leave's `transform` composes with it). It was a custom
 * property on the region, which every element in the region inherits: setting
 * it and lifting it restyled both cards whole, the leaver and the new card
 * (some 1,400 elements on Palettes -> Home at 390; 112 ms and 53 ms of style
 * on a 4x phone, in the leave's first frame and 700 ms later).
 */
function pin(w: HTMLElement, dx: number, dy: number): void {
    const cards = [...w.querySelectorAll<HTMLElement>(":scope > .vj-enter-leave-active")];
    const mine = { n: (pins.get(w)?.n ?? 0) + 1, cards };
    pins.set(w, mine);
    for (const card of cards) card.style.setProperty("translate", `${dx}px ${dy}px`);
    window.setTimeout(() => {
        if (pins.get(w) === mine) unpin(w);
    }, SETTLED_MS);
}

function unpin(w: HTMLElement): void {
    const held = pins.get(w);
    if (held === undefined) return;
    pins.delete(w);
    for (const card of held.cards) card.style.removeProperty("translate");
}

/** The pass under way: what joins it is applied before its last read. */
interface Pass {
    container: HTMLElement;
    join: (mutate: () => unknown) => void;
    ended: Promise<void>;
}
let pass: Pass | null = null;

export async function flipRegions(container: HTMLElement | null, mutate: () => unknown): Promise<void> {
    if (container === null || matchMedia("(prefers-reduced-motion: reduce)").matches) {
        await mutate();
        return;
    }
    if (pass?.container === container) {
        pass.join(mutate);
        return pass.ended;
    }
    let applying = false;
    let commits: (() => unknown)[] = [mutate];
    let applied: unknown[] = [];
    const mine: Pass = {
        container,
        join: (m) => void (applying ? applied.push(m()) : commits.push(m)),
        ended: Promise.resolve(),
    };
    pass = mine;
    mine.ended = travel(container, async () => {
        try {
            // a turn of the microtask queue: the other region's commit, called
            // in this same task, joins before anything is written
            await Promise.resolve();
            applying = true;
            applied.push(...commits.map((m) => m()));
            commits = [];
            while (applied.length > 0) {
                const due = applied;
                applied = [];
                await Promise.all(due);
                await nextTick();
            }
        } finally {
            if (pass === mine) pass = null;
        }
    });
    return mine.ended;
}

async function travel(container: HTMLElement, mutate: () => Promise<void>): Promise<void> {
    const regions = () => [...container.querySelectorAll<HTMLElement>(":scope > .pane-wrapper")];

    // READ, before the commit: each region as drawn, a travel in flight included.
    const clock = panelClock(container);
    const y0 = window.scrollY;
    const first = new Map(regions().map((w) => [w, w.getBoundingClientRect()] as const));

    await mutate();

    // Lift what the last commit left in flight, so the read below is each
    // region's own seat. Nothing is drawn between this and the new travel.
    const now = regions();
    for (const w of now) {
        travels.get(w)?.cancel();
        travels.delete(w);
        unpin(w);
    }

    // READ, after the commit: every seat in one layout.
    const y1 = window.scrollY;
    const seats = now.map(
        (w) =>
            [
                w,
                w.getBoundingClientRect(),
                w.querySelector(":scope > .vj-enter-enter-active") !== null,
            ] as const,
    );

    // WRITE. G6: the scroll is kept, unless the anchor region now ends above
    // it (the case the browser would clamp anyway); then the anchor is landed
    // on, at once. The offsets are taken in document space, so the scroll
    // cancels out of them.
    const anchor = seats[0];
    if (anchor && anchor[1].bottom < 0) anchor[0].scrollIntoView({ block: "start", behavior: "instant" });
    for (const [w, seat, dealing] of seats) {
        const was = first.get(w);
        if (was === undefined) continue;
        const dx = was.left - seat.left;
        const dy = was.top + y0 - (seat.top + y1);
        if (Math.abs(dx) < 1 && Math.abs(dy) < 1) continue;
        if (dealing) {
            pin(w, dx, dy);
            continue;
        }
        const move = w.animate([{ translate: `${dx}px ${dy}px` }, { translate: "0px 0px" }], {
            duration: clock,
            easing: EASE,
        });
        travels.set(w, move);
        const done = () => {
            if (travels.get(w) === move) travels.delete(w);
        };
        move.finished.then(done, done);
    }
}
