import { shallowRef, toValue, watch, type MaybeRefOrGetter, type ShallowRef } from "vue";

/**
 * The control that opened a dialog, for glass's `origin`.
 *
 * A dialog here can be opened by a palette's menu or a dock seat, several emits away from the
 * press, so the press is read where every one of them passes: a click (a mouse, a finger, and
 * the keyboard's Enter or Space on a button all make one), or Enter and Space themselves for a
 * control that answers the key. Safari does not focus a button it clicks, so focus cannot say.
 */
const CONTROL = "button, a[href], [role='button'], [role='menuitem']";
let pressed: HTMLElement | null = null;

/** A menu's row leaves with its menu: what stays on the page is the button that opened it. */
function standing(control: HTMLElement | null): HTMLElement | null {
    let at = control;
    for (let menu = at?.closest("[role='menu']"); menu; menu = at?.closest("[role='menu']"))
        at = document.getElementById(menu.getAttribute("aria-labelledby") ?? "");
    return at;
}

function notePress(event: Event): void {
    if (event instanceof KeyboardEvent && event.key !== "Enter" && event.key !== " ") return;
    const target = event.target instanceof Element ? event.target : null;
    pressed = standing(target?.closest<HTMLElement>(CONTROL) ?? null);
}
document.addEventListener("click", notePress, true);
document.addEventListener("keydown", notePress, true);

/** Whether the control shows: not scrolled off the page, nor out of the pane that scrolls it. */
function shows(el: HTMLElement): boolean {
    const { x, y, width, height } = el.getBoundingClientRect();
    if (width < 1 || height < 1) return false;
    return document.elementsFromPoint(x + width / 2, y + height / 2).some((hit) => el.contains(hit));
}

/**
 * `origin` for a dialog's `Dialog`: the control pressed to open it, or `null` (the dialog then
 * fades in where it stands) when that control does not show. On close, focus goes back to the
 * control: these dialogs have no `DialogTrigger`, so glass has none to give it to.
 */
export function useOpener(open: MaybeRefOrGetter<boolean>): Readonly<ShallowRef<HTMLElement | null>> {
    const origin = shallowRef<HTMLElement | null>(null);
    let opener: HTMLElement | null = null;
    watch(
        () => toValue(open),
        (isOpen) => {
            if (!isOpen) return;
            opener = pressed;
            origin.value = opener && shows(opener) ? opener : null;
        },
        { immediate: true, flush: "sync" },
    );
    // After the render that closes the dialog: until then its focus trap pulls focus back in.
    watch(
        () => toValue(open),
        (isOpen) => {
            if (!isOpen) opener?.focus({ preventScroll: true });
        },
        { flush: "post" },
    );
    return origin;
}
