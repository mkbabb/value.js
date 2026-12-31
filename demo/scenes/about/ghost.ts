/**
 * c19 round 2 (the judge on 4ff5f93aa: between the out and the in the card
 * still stood bare, 80 to 102 ms a change at a desk and 106 to 184 ms on a
 * throttled phone, while one frame laid the whole new space out). The old
 * body's look, held while the new space is laid out under it.
 *
 * The old space and the new one are the same nodes, so the new one could
 * only be laid out once the old one had gone, and the card stood empty for
 * that frame. Now what the reader can see of the body is copied as it
 * stands into one layer over it, out of the flow, each piece at the place
 * it holds. The body under the layer is hidden and takes the new space
 * while the layer fades out; when it has gone, the new body, already laid
 * out and drawn, fades in.
 *
 * Only what is in view is copied (c19 round 3: copied whole, the blocks in
 * view at a desk were some 2,000 elements, most of them below the fold, all
 * styled and laid out again in the change's first frame). A block that
 * stands partly in view and only stacks boxes (no text of its own, no
 * scroll, every child a block) is copied empty, and each of its children is
 * placed in it at its own box: copied in turn if it too is cut by the view's
 * edge, else whole. A child out of view keeps its place among its siblings,
 * empty and unseen, so the selectors and counters that read the siblings
 * read the same.
 *
 * The copies carry no ids and none of the page's markers (About's `data-*`
 * names), so nothing that reads the page reads them, and the layer is inert:
 * hidden from assistive tech, never focused, and a press or a wheel passes
 * through it to the page. They keep their classes and scope attributes, so
 * they are styled as the blocks were, and a pannable row keeps where it was
 * panned to.
 */

/**
 * About's own names on its blocks: the page reads these, the copies drop
 * them. `sized` lets the guide skip its sections out of view at the size they
 * were last drawn at (Markdown.vue). A copy has never been drawn, so its
 * skipped sections would stand first at the estimate, then at their size.
 */
const MARKER = /^data-(space-facts|fact|road|mix|code|guide|o18|veiled|probe|sized)/;

function unmark(el: Element): void {
    el.removeAttribute("id");
    for (const name of el.getAttributeNames()) if (MARKER.test(name)) el.removeAttribute(name);
}

export interface Ghost {
    /** The layer: fade it out, hold its place. */
    readonly el: HTMLElement;
    /** Where the layer's top stands in the window as it is made (it is the port's padding box). */
    readonly top: number;
    remove(): void;
}

interface View {
    top: number;
    bottom: number;
}

const BLOCK = /^(block|flex|grid|flow-root|list-item)$/;

/** A box that only stacks block boxes: its children can each be placed at their own box. */
function stacks(el: Element): boolean {
    if (!el.firstElementChild) return false;
    for (const n of el.childNodes) if (n.nodeType === Node.TEXT_NODE && n.textContent!.trim()) return false;
    const s = getComputedStyle(el);
    if (!BLOCK.test(s.display) || s.overflowX !== "visible" || s.overflowY !== "visible" || s.columnCount !== "auto") return false;
    for (const child of el.children) {
        const d = getComputedStyle(child).display;
        if (d === "contents" || d.startsWith("inline")) return false;
    }
    return true;
}

/** Stand `copy` at `r`, in the box whose padding box starts at (`left`, `top`) in the window. */
function stand(copy: Element, r: DOMRect, left: number, top: number): void {
    Object.assign((copy as HTMLElement).style, {
        position: "absolute",
        top: `${r.top - top}px`,
        left: `${r.left - left}px`,
        width: `${r.width}px`,
        height: `${r.height}px`,
        margin: "0",
        boxSizing: "border-box",
        gridArea: "auto",
    });
}

/** `el` as the reader sees it in `view`; `panned` collects the copies to scroll as their originals stand. */
function copyOf(el: Element, r: DOMRect, view: View, panned: [Element, number, number][]): Element {
    if ((r.top < view.top || r.bottom > view.bottom) && stacks(el)) {
        const copy = el.cloneNode(false) as Element;
        unmark(copy);
        const left = r.left + el.clientLeft;
        const top = r.top + el.clientTop;
        for (const child of el.children) {
            const cr = child.getBoundingClientRect();
            let inner: Element;
            if (cr.bottom <= view.top || cr.top >= view.bottom) {
                // Out of view: in its place among its siblings, empty and unseen.
                inner = child.cloneNode(false) as Element;
                unmark(inner);
                Object.assign((inner as HTMLElement).style, { position: "absolute", visibility: "hidden", width: "0", height: "0", padding: "0", border: "0", margin: "0" });
            } else {
                inner = copyOf(child, cr, view, panned);
                stand(inner, cr, left, top);
            }
            copy.append(inner);
        }
        return copy;
    }
    const copy = el.cloneNode(true) as Element;
    const from = [el, ...el.querySelectorAll("*")];
    const to = [copy, ...copy.querySelectorAll("*")];
    for (let i = 0; i < from.length; i++) {
        const a = from[i]!;
        unmark(to[i]!);
        if (a.scrollLeft || a.scrollTop) panned.push([to[i]!, a.scrollLeft, a.scrollTop]);
    }
    return copy;
}

/**
 * Copy what the reader can see of `blocks` into one layer in `port` (their
 * positioned container: the pane's scroll port), each at its block's place.
 * Null when none is in view: the body is not seen, and nothing need stand
 * over it.
 */
export function ghostOf(port: HTMLElement, blocks: readonly HTMLElement[]): Ghost | null {
    const box = port.getBoundingClientRect();
    // The port's padding box, in the coordinates its content scrolls in.
    const originTop = box.top + port.clientTop - port.scrollTop;
    const originLeft = box.left + port.clientLeft - port.scrollLeft;
    // What the reader can see: the port's own view where it scrolls, else
    // the window's (a phone, where the page scrolls).
    const scrolls = port.scrollHeight > port.clientHeight + 1;
    const view: View = {
        top: Math.max(0, scrolls ? box.top + port.clientTop : box.top),
        bottom: Math.min(innerHeight, scrolls ? box.top + port.clientTop + port.clientHeight : box.bottom),
    };

    const layer = document.createElement("div");
    layer.setAttribute("data-about-ghost", "");
    layer.inert = true;
    Object.assign(layer.style, { position: "absolute", top: "0", left: "0", width: "0", height: "0" });

    const panned: [Element, number, number][] = [];
    for (const block of blocks) {
        const r = block.getBoundingClientRect();
        if (r.height === 0 || r.bottom <= view.top || r.top >= view.bottom) continue;
        const copy = copyOf(block, r, view, panned);
        stand(copy, r, originLeft, originTop);
        layer.append(copy);
    }
    if (!layer.childElementCount) return null;
    port.append(layer);
    for (const [el, left, top] of panned) el.scrollTo({ left, top, behavior: "instant" });
    return { el: layer, top: originTop, remove: () => layer.remove() };
}
