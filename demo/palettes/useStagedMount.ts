import { computed, onActivated, onDeactivated, onScopeDispose, ref, watch, type ComputedRef, type Ref } from "vue";
import { afterPaint } from "../shell/afterPaint";

/** The first screenful: the tallest band holds fewer cards than this. */
export const FIRST_CARDS = 8;
/** How many cards join after each painted frame. */
export const CARDS_PER_FRAME = 3;

/**
 * Mounts a long list a few items at a time. The first screenful mounts with the
 * list; the rest join after each painted frame, so no one task carries them all
 * (fifty palette cards were one task of about a second on a slow phone).
 *
 * `restBlockSize` is the height the items still to come will take, read off the
 * ones already painted, so the page keeps its length while they join.
 */
export function useStagedMount<T>(
    items: Readonly<Ref<readonly T[]>>,
    list: Readonly<Ref<HTMLElement | null>>,
): { shown: ComputedRef<readonly T[]>; restBlockSize: Readonly<Ref<number>>; restart: () => void } {
    const count = ref(FIRST_CARDS);
    const restBlockSize = ref(0);
    let running = false;
    let parked = false;

    function run(): void {
        if (running || parked || list.value === null || count.value >= items.value.length) return;
        running = true;
        afterPaint(step);
    }
    function step(): void {
        running = false;
        const el = list.value;
        if (parked || el === null) return;
        const rest = Math.max(0, items.value.length - count.value - CARDS_PER_FRAME);
        // Read before this step writes, while the frame just painted still has
        // its boxes laid out. The spacer is part of the box, so it comes off.
        const each = (el.offsetHeight - restBlockSize.value) / count.value;
        restBlockSize.value = Math.round(each * rest);
        count.value += CARDS_PER_FRAME;
        run();
    }

    // A shorter list keeps what it shows; a longer one stages only what is new.
    watch(
        [() => items.value.length, list],
        ([length]) => {
            count.value = Math.max(FIRST_CARDS, Math.min(count.value, length));
            run();
        },
        { immediate: true, flush: "post" },
    );
    onDeactivated(() => (parked = true));
    onActivated(() => {
        parked = false;
        run();
    });
    onScopeDispose(() => (parked = true));

    return {
        shown: computed(() => items.value.slice(0, count.value)),
        restBlockSize,
        /** The list is about to be mounted anew: from its first screenful. */
        restart: () => {
            count.value = FIRST_CARDS;
            restBlockSize.value = 0;
        },
    };
}
