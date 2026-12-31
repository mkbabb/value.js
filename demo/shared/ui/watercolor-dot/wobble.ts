/**
 * The living dot's wobble: five channels (scaleX, scaleY, skewX, skewY,
 * rotate), each easing between random targets on its own clock, so the dot
 * breathes and never repeats. The amplitudes are small: a soft breathing,
 * never a taffy-pull.
 */
const AMPLITUDE = [0.045, 0.045, 1.6, 1.6, 1.4] as const;

/** How long one stretch of the wobble plays before the next is drawn up. */
export const WOBBLE_STRETCH_MS = 20_000;
/** The spacing of a stretch's keyframes: between two, a straight line stays
 *  within a hundredth of a pixel of the curve on a 56 px dot. */
const STEP_MS = 100;

interface Channel {
    from: number;
    to: number;
    start: number;
    duration: number;
}

/** Each call returns the keyframes of the next stretch; it begins on the pose the last one ended on. */
export function createWobble(rng: () => number, cycle: number): () => Keyframe[] {
    const length = () => cycle * (0.5 + rng() * 1.3);
    const target = () => -1 + rng() * 2;
    const channels: Channel[] = AMPLITUDE.map(() => {
        const duration = length();
        const phase = rng();
        return { from: 0, to: target(), start: -phase * duration, duration };
    });

    const at = (now: number): string => {
        const v = channels.map((c, i) => {
            while (now >= c.start + c.duration) {
                c.start += c.duration;
                c.from = c.to;
                c.to = target();
                c.duration = length();
            }
            // a sine ease: every channel comes to rest before it turns
            const ease = 0.5 - 0.5 * Math.cos((Math.PI * (now - c.start)) / c.duration);
            return (c.from + ease * (c.to - c.from)) * AMPLITUDE[i]!;
        });
        return `scale(${(1 + v[0]!).toFixed(4)}, ${(1 + v[1]!).toFixed(4)}) skew(${v[2]!.toFixed(3)}deg, ${v[3]!.toFixed(3)}deg) rotate(${v[4]!.toFixed(3)}deg)`;
    };

    let now = 0;
    return () => {
        const frames: Keyframe[] = [{ transform: at(now) }];
        for (const end = now + WOBBLE_STRETCH_MS; now < end; ) frames.push({ transform: at((now += STEP_MS)) });
        return frames;
    };
}
