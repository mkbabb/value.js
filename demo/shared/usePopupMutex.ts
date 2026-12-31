// SERVED MODEL: claude-opus-5-5
/**
 * usePopupMutex — THE ONE single-open mutex for a group of popups
 * (A2-VA-L1-16). The app had three: this composable (a local fork of the one
 * glass retired at the D-II tranche, held by the dock), `useHoverPopover` (an
 * index mutex for a row of swatches) and an `activeHover` prop + emit chain
 * the dock's action bar threaded through every ActionButton. One keyed mutex
 * serves all three now; a key is whatever names a popup in its group (the
 * dock's popup names, a swatch's index, a scene action's token).
 *
 *   - `handOff` (default `"after-leave"`): swapping from one open popup to
 *     another closes the first and opens the second once the first has
 *     finished leaving, on glass's `leave-finished` (glass 11.1.1), so two
 *     panels never cross-fade on top of each other (the dock's menus). It was
 *     a 180 ms timer, which 11.1.1's exits (about 220 ms for a menu or a
 *     select) outlast. `"at-once"` swaps in the same tick (hover cards, whose
 *     own open/close delays already pace the hand-off).
 *   - A2-VA-L2-11: a popup never outlives its pane — a group mounted under the
 *     pane KeepAlive closes when its pane is deactivated (shell/usePanePopups).
 */
import { computed, onDeactivated, onUnmounted, ref } from "vue";
import type { Ref, WritableComputedRef } from "vue";

export type PopupKey = string | number;

export interface UsePopupMutexOptions {
    /** When a swap opens the next popup: once the last has left (default), or at once. */
    handOff?: "after-leave" | "at-once";
}

/** The surfaces a swapping group holds (glass's `leave-finished` kinds): the dock's menus and select. */
const POPUP_KINDS = new Set(["menu", "select"]);
/**
 * A backstop, not the pacing: a popup that closes before its content has
 * mounted runs no exit and sends no `leave-finished`.
 */
const LEAVE_BACKSTOP_MS = 1000;

export interface UsePopupMutexReturn<K extends PopupKey> {
    /** Currently open popup key, or null */
    current: Ref<K | null>;
    /** Whether any popup is open or mid-swap */
    isAnyOpen: Ref<boolean>;
    /** Open or close one popup — the `update:open` handler of its trigger. */
    setOpen(key: K, open: boolean): void;
    /** Close whatever is open. */
    close(): void;
    /** A writable computed get/set for one popup key (a `v-model:open`). */
    popupModel(key: K): WritableComputedRef<boolean>;
}

export function usePopupMutex<K extends PopupKey>(
    options?: UsePopupMutexOptions,
): UsePopupMutexReturn<K> {
    const { handOff = "after-leave" } = options ?? {};

    const current = ref<K | null>(null) as Ref<K | null>;
    const pending = ref<K | null>(null) as Ref<K | null>;
    let cancelSwap: (() => void) | null = null;

    function clearSwap() {
        cancelSwap?.();
        cancelSwap = null;
    }

    /** Opens the pending popup once the one that just closed has left. */
    function openAfterLeave() {
        const open = () => {
            clearSwap();
            current.value = pending.value;
            pending.value = null;
        };
        const onLeft = (e: Event) => {
            const kind = (e as CustomEvent<{ kind?: string }>).detail?.kind;
            if (kind !== undefined && POPUP_KINDS.has(kind)) open();
        };
        document.addEventListener("leave-finished", onLeft, true);
        const backstop = setTimeout(open, LEAVE_BACKSTOP_MS);
        cancelSwap = () => {
            document.removeEventListener("leave-finished", onLeft, true);
            clearTimeout(backstop);
        };
    }

    function setOpen(key: K, open: boolean) {
        if (open) {
            if (current.value === key) return;
            // A press during a swap names the next popup; it still waits for
            // the leave, so it never opens over the one still leaving.
            if (pending.value !== null) {
                pending.value = key;
                return;
            }
            clearSwap();

            // Swapping: close current, then open new once it has left
            if (handOff === "after-leave" && current.value !== null && typeof document !== "undefined") {
                pending.value = key;
                current.value = null;
                openAfterLeave();
                return;
            }

            pending.value = null;
            current.value = key;
            return;
        }

        // Closing
        if (pending.value === key) {
            clearSwap();
            pending.value = null;
        }
        if (current.value === key) {
            current.value = null;
        }
    }

    function close() {
        clearSwap();
        pending.value = null;
        current.value = null;
    }

    const isAnyOpen = computed(
        () => current.value !== null || pending.value !== null,
    );

    function popupModel(key: K): WritableComputedRef<boolean> {
        return computed({
            get: () => current.value === key,
            set: (open: boolean) => setOpen(key, open),
        });
    }

    onDeactivated(close);
    onUnmounted(clearSwap);

    return { current, isAnyOpen, setOpen, close, popupModel };
}
