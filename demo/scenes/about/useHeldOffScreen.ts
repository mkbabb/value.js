import { computed, inject, readonly, ref, type Ref } from "vue";
import { useIntersectionObserver } from "@vueuse/core";
import { COLOR_MODEL_KEY } from "../../color-session/keys";
import { useHeldWhileLive } from "../../color-session/useAtmosphereFrameCoalesce";

/**
 * c60s repair (the judge's drag bench, 83c22950c): `shown` is `source`, held
 * while a drag drives the colour and `target` is out of sight, and the latest
 * once either ends; `seen` is whether `target` is in sight, `live` whether a
 * drag drives the colour.
 *
 * About's road and mixing strips follow the picker 1:1 where they are seen
 * (beside the picker at a desk). On a phone About sits under the picker, out
 * of sight for the whole drag, and rewriting it every frame cost the drag its
 * frames (390, 4x CPU: median frame 66-74 ms against production's 8.5-15).
 * The view is the scroll port's as well as the page's: an intersection with
 * the implicit root is clipped by every scrolling ancestor, so a section
 * scrolled out of the card's own port counts as unseen.
 */
export function useHeldOffScreen<T>(source: Readonly<Ref<T>>, target: Readonly<Ref<HTMLElement | null>>) {
    const live = inject(COLOR_MODEL_KEY, null)?.colourLive;
    const seen = ref(false);
    useIntersectionObserver(target, (entries) => {
        const last = entries[entries.length - 1];
        if (last) seen.value = last.isIntersecting;
    });
    const shown = live ? useHeldWhileLive(source, computed(() => live.value && !seen.value)) : source;
    return { shown, seen: readonly(seen), live: live ?? readonly(ref(false)) };
}
