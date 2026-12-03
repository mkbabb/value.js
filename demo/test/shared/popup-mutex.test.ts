/**
 * usePopupMutex's "after-leave" hand-off: the next popup opens once the one
 * that closed has finished leaving (glass's `leave-finished`), and a press made
 * while that swap waits names the next popup without opening it over the one
 * still leaving.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { defineComponent, h } from "vue";
import { mount } from "@vue/test-utils";
import { usePopupMutex, type UsePopupMutexReturn } from "../../shared/usePopupMutex";

function host() {
    let mutex!: UsePopupMutexReturn<string>;
    const wrapper = mount(
        defineComponent({
            setup() {
                mutex = usePopupMutex<string>();
                return () => h("div");
            },
        }),
    );
    return { mutex, wrapper };
}

const leaveFinished = (kind: string) =>
    document.body.dispatchEvent(new CustomEvent("leave-finished", { bubbles: true, detail: { kind } }));

afterEach(() => {
    vi.useRealTimers();
});

describe("usePopupMutex after-leave", () => {
    it("opens the next popup on the first one's leave-finished", () => {
        const { mutex, wrapper } = host();
        mutex.setOpen("a", true);
        mutex.setOpen("b", true);
        expect(mutex.current.value).toBeNull();
        expect(mutex.isAnyOpen.value).toBe(true);
        leaveFinished("menu");
        expect(mutex.current.value).toBe("b");
        wrapper.unmount();
    });

    it("a press during the swap waits for the same leave, and the last press wins", () => {
        const { mutex, wrapper } = host();
        mutex.setOpen("a", true);
        mutex.setOpen("b", true);
        mutex.setOpen("c", true);
        expect(mutex.current.value, "nothing opens over the popup still leaving").toBeNull();
        leaveFinished("select");
        expect(mutex.current.value).toBe("c");
        wrapper.unmount();
    });

    it("a leave of another kind does not end the wait; the backstop does", () => {
        vi.useFakeTimers();
        const { mutex, wrapper } = host();
        mutex.setOpen("a", true);
        mutex.setOpen("b", true);
        leaveFinished("dialog");
        expect(mutex.current.value).toBeNull();
        vi.advanceTimersByTime(1000);
        expect(mutex.current.value).toBe("b");
        wrapper.unmount();
    });

    it("closing the popup a swap waits for cancels the swap", () => {
        const { mutex, wrapper } = host();
        mutex.setOpen("a", true);
        mutex.setOpen("b", true);
        mutex.setOpen("b", false);
        leaveFinished("menu");
        expect(mutex.current.value).toBeNull();
        expect(mutex.isAnyOpen.value).toBe(false);
        wrapper.unmount();
    });
});
