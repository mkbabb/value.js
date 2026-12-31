/**
 * Runs `run` in a task after the next frame has painted: a frame callback
 * posts a message, and the message's task follows that frame's paint (the
 * boot's own yield, App.vue). The FORTIETH order, B-2: a press is answered on
 * its own frame and the work it starts runs after that frame is on screen.
 *
 * Every caller of one frame shares ONE task: the two regions of a page change
 * commit together, so the page is styled and laid out once for both.
 */
let waiting: (() => void)[] = [];

export function afterPaint(run: () => void): void {
    waiting.push(run);
    if (waiting.length > 1) return;
    requestAnimationFrame(() => {
        const { port1, port2 } = new MessageChannel();
        port1.onmessage = () => {
            port1.close();
            const due = waiting;
            waiting = [];
            for (const each of due) each();
        };
        port2.postMessage(null);
    });
}
