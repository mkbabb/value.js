/**
 * A press on the drawn page, before it is alive, is kept by the head's script
 * and given to the same element once its region has hydrated. Every press in
 * that window was lost (6 of 6 on a slow phone).
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createSSRApp, defineAsyncComponent, defineComponent, h, nextTick, type HydrationStrategy } from "vue";
import { renderToString } from "vue/server-renderer";
import { answerEarlyPress, dropEarlyPress, holdsEarlyPress, stopEarlyPress } from "../../app/composables/boot/earlyPress";

const html = readFileSync(path.resolve(import.meta.dirname, "../../app/index.html"), "utf8");
const script = /<script id="vjs-early-press">([\s\S]*?)<\/script>/.exec(html)![1]!;

// jsdom has no PointerEvent.
class PointerEventStub extends MouseEvent {
    pointerId: number;
    pointerType: string;
    isPrimary: boolean;
    constructor(type: string, init: PointerEventInit = {}) {
        super(type, init);
        this.pointerId = init.pointerId ?? 0;
        this.pointerType = init.pointerType ?? "";
        this.isPrimary = init.isPrimary ?? false;
    }
}
const press = (el: Element, type: string, x = 0, y = 0, init: PointerEventInit = {}) =>
    el.dispatchEvent(new PointerEvent(type, { bubbles: true, isPrimary: true, pointerId: 7, pointerType: "touch", clientX: x, clientY: y, ...init }));

let room: HTMLElement;
let heard: string[];
const hear = (el: Element) => {
    for (const type of ["pointerdown", "pointermove", "pointerup", "click"]) {
        el.addEventListener(type, (e) => heard.push(`${type} ${(e as PointerEvent).clientX},${(e as PointerEvent).clientY}`));
    }
};
beforeEach(() => {
    vi.stubGlobal("PointerEvent", PointerEventStub);
    document.documentElement.dataset.firstView = "shell";
    room = document.body.appendChild(document.createElement("div"));
    room.innerHTML = `<div id="stage"><button>open</button><a href="#/mix">mix</a><span role="slider"></span></div><div id="beside"></div>`;
    heard = [];
    new Function(script)();
});
afterEach(() => {
    stopEarlyPress();
    room.remove();
    vi.unstubAllGlobals();
    delete document.documentElement.dataset.firstView;
});
const at = (sel: string) => room.querySelector(sel)!;

describe("the early press", () => {
    it("is given to the element it landed on, whole and once, where that element now stands", () => {
        const button = at("button");
        press(button, "pointerdown", 10, 20);
        press(button, "pointerup", 10, 20);
        press(button, "click", 10, 20);
        // The page moved 5 px down while it came alive.
        button.getBoundingClientRect = () => new DOMRect(0, 5, 40, 40);
        hear(button);
        expect(holdsEarlyPress([at("#beside")])).toBe(false);
        expect(holdsEarlyPress([at("#stage")])).toBe(true);
        answerEarlyPress([at("#beside")]);
        expect(heard).toEqual([]);
        answerEarlyPress([at("#stage")]);
        expect(heard).toEqual(["pointerdown 10,25", "pointerup 10,25", "click 10,25"]);
        answerEarlyPress([at("#stage")]);
        expect(heard).toHaveLength(3);
    });

    it("is the last one; a drag keeps its start and its latest place", () => {
        press(at("a"), "pointerdown");
        const button = at("button");
        press(button, "pointerdown", 1, 1);
        for (const x of [5, 9, 13]) press(button, "pointermove", x, 1);
        hear(button);
        answerEarlyPress([at("#stage")]);
        expect(heard).toEqual(["pointerdown 1,1", "pointermove 13,1"]);
    });

    it("a scroll, a link and a lifted finger on a slider are not replayed", () => {
        hear(at("#stage"));
        const none = (el: Element, ...types: string[]) => {
            types.forEach((t) => press(el, t));
            heard = [];
            answerEarlyPress([at("#stage")]);
            expect(heard).toEqual([]);
        };
        none(at("button"), "pointerdown", "pointercancel");
        none(at("a"), "pointerdown", "pointerup", "click");
        none(at("[role=slider]"), "pointerdown", "pointerup");
        press(at("button"), "pointerdown");
        dropEarlyPress([at("#stage")]);
        expect(holdsEarlyPress([at("#stage")])).toBe(false);
    });

    it("listens only on the drawn first view, and stops when told", () => {
        stopEarlyPress();
        document.documentElement.dataset.firstView = "client";
        new Function(script)();
        expect(window.__vjsEarlyPress).toBeUndefined();
    });

    it("the drawn element is the hydrated one: the press reaches the live handler", async () => {
        let presses = 0;
        const Pane = defineComponent({ render: () => h("section", [h("button", { onPointerdown: () => presses++ }, "live")]) });
        let hydrate!: () => void;
        let region: Element[] = [];
        const strategy: HydrationStrategy = (go, forEach) => {
            forEach((el) => void region.push(el));
            hydrate = go;
        };
        const Root = { render: () => h("div", [h(defineAsyncComponent({ loader: () => Promise.resolve(Pane), hydrate: strategy }))]) };
        const drawn = { render: () => h("div", [h(Pane)]) };
        const root = at("#beside") as HTMLElement;
        root.innerHTML = await renderToString(createSSRApp(drawn));
        press(root.querySelector("button")!, "pointerdown");
        const app = createSSRApp(Root);
        app.mount(root);
        await new Promise((r) => setTimeout(r));
        expect(holdsEarlyPress(region)).toBe(true);
        hydrate();
        await nextTick();
        answerEarlyPress(region);
        expect(presses).toBe(1);
        app.unmount();
    });
});
