/**
 * A press made on the drawn page before it is alive.
 *
 * The first view of `/` is drawn from the document and hydrated later; on a
 * slow line a tap in between went nowhere (0, 0.6 and 1.5 s after Home was
 * drawn, on a throttled phone: 6 of 6 lost). A script in the head
 * (index.html, `vjs-early-press`) keeps the last press. The region it landed
 * in hydrates at once instead of when idle, and the press is then given to the
 * same element: hydration adopts the drawn elements, it does not replace them.
 */

/** What the head's script keeps: the last press's events, and where its element stood. */
interface EarlyPress {
    events: PointerEvent[];
    box: DOMRect | null;
    stop: () => void;
}
declare global {
    interface Window {
        __vjsEarlyPress?: EarlyPress;
    }
}

/** Elements the browser answers itself, drawn or alive. */
const NATIVE = "a[href], input, textarea, select, label, [contenteditable]";
/**
 * reka's slider captures the pointer before it reads the press, and a finger
 * that has left cannot be captured, so a slider takes a late touch only while
 * the finger is still down.
 */
const CAPTURES = "[data-slider-impl], [role='slider']";

function pressIn(region: readonly Element[]): { el: Element; press: EarlyPress } | null {
    const press = typeof window === "undefined" ? undefined : window.__vjsEarlyPress;
    const el = press?.events[0]?.target;
    if (!press || !(el instanceof Element) || !region.some((r) => r.contains(el))) return null;
    return { el, press };
}

/** Whether the last early press landed in `region`. */
export const holdsEarlyPress = (region: readonly Element[]): boolean => pressIn(region) !== null;

/** Forget a press that landed in `region`: the region has it already. */
export function dropEarlyPress(region: readonly Element[]): void {
    const found = pressIn(region);
    if (found) found.press.events = [];
}

/** Give the early press in `region`, if any, to the control it landed on. */
export function answerEarlyPress(region: readonly Element[]): void {
    const found = pressIn(region);
    if (!found) return;
    const { el, press } = found;
    const { events, box } = press;
    press.events = [];
    if (!el.isConnected || el.closest(NATIVE)) return;
    const lifted = events.some((e) => e.type === "pointerup");
    if (lifted && events[0]!.pointerType === "touch" && el.closest(CAPTURES)) return;
    // The press keeps its place on the element, wherever that stands now.
    const now = el.getBoundingClientRect();
    const dx = box ? now.left - box.left : 0;
    const dy = box ? now.top - box.top : 0;
    for (const e of events) {
        el.dispatchEvent(
            new PointerEvent(e.type, {
                bubbles: true,
                cancelable: true,
                composed: true,
                pointerId: e.pointerId,
                pointerType: e.pointerType,
                isPrimary: e.isPrimary,
                clientX: e.clientX + dx,
                clientY: e.clientY + dy,
                button: e.button,
                buttons: e.buttons,
                detail: e.detail,
                ctrlKey: e.ctrlKey,
                shiftKey: e.shiftKey,
                altKey: e.altKey,
                metaKey: e.metaKey,
            }),
        );
    }
    // The head heard the replay too, and it has been answered.
    press.events = [];
}

/** Every drawn region is alive: the head's listeners go. */
export function stopEarlyPress(): void {
    if (typeof window === "undefined") return;
    window.__vjsEarlyPress?.stop();
    delete window.__vjsEarlyPress;
}
