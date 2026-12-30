/**
 * The channel sliders' iOS Safari pointer-capture recovery and their pointer
 * debug log. `pointercancel` releases any capture the slider still holds, and
 * a document-level net force-releases one left behind after a cancel. The
 * touch's direction is glass's own (its Slider, since 11.2.0).
 */

import { onMounted, onUnmounted, ref, watch, nextTick, type WatchSource } from "vue";
import type { usePointerDebug } from "../../../debug/usePointerDebug";

type PointerDebug = ReturnType<typeof usePointerDebug>;

/** One wrapper's capture recovery. Returns the cleanup. */
function attachChannelSlider(el: HTMLElement, log: (e: Event, tag: string) => void): () => void {
    const onPointerCancel = (e: PointerEvent) => {
        try {
            (e.target as HTMLElement | null)?.releasePointerCapture?.(e.pointerId);
        } catch {
            /* not captured */
        }
    };
    const onLostPointerCapture = (e: Event) => log(e, "lostcap");
    el.addEventListener("pointercancel", onPointerCancel);
    el.addEventListener("lostpointercapture", onLostPointerCapture);
    return () => {
        el.removeEventListener("pointercancel", onPointerCancel);
        el.removeEventListener("lostpointercapture", onLostPointerCapture);
    };
}

export function useSliderCaptureRecovery(opts: {
    currentColorSpace: WatchSource<string>;
    debug: PointerDebug;
}) {
    const { currentColorSpace, debug } = opts;
    const sliderWrapperEls = ref<Record<string, HTMLElement>>({});
    let cleanups: (() => void)[] = [];

    // Re-attached when the colour space changes (the rows re-render), never
    // per reactive tick.
    function attach() {
        cleanups.forEach((fn) => fn());
        cleanups = Object.entries(sliderWrapperEls.value).map(([component, el]) =>
            attachChannelSlider(el, (e, tag) => debug.logEvent(e as PointerEvent, `sl:${component}:${tag}`)),
        );
    }
    watch(currentColorSpace, () => nextTick(attach), { immediate: true });

    // Document-level safety net: force-release pointer capture on any element
    // that still holds it after pointercancel.
    function onDocPointerCancel(e: PointerEvent) {
        const t = e.target as HTMLElement;
        if (t?.hasPointerCapture?.(e.pointerId)) {
            debug.log("doc:cancel-release", e.pointerId, e.target, true, "force-released");
            try {
                t.releasePointerCapture(e.pointerId);
            } catch {
                /* already released */
            }
        } else {
            debug.logEvent(e, "doc:cancel");
        }
    }

    onMounted(() => document.addEventListener("pointercancel", onDocPointerCancel));
    onUnmounted(() => {
        document.removeEventListener("pointercancel", onDocPointerCancel);
        cleanups.forEach((fn) => fn());
        cleanups = [];
    });

    return { sliderWrapperEls };
}
