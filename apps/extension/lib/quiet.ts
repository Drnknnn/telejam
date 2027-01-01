/**
 * Netflix blendet seine Bedienung ein, sobald es Bewegung bemerkt. Zwei Dinge sind keine:
 * Mausmeldungen des Browsers, obwohl die Maus steht, und die kleinen Tempowechsel, mit denen wir nachziehen.
 */
export function keepQuiet(page: EventTarget, active: () => boolean) {
  const last = new Map<string, string>();
  for (const type of ["mousemove", "pointermove"])
    page.addEventListener(
      type,
      (event) => {
        const { screenX, screenY, buttons } = event as MouseEvent;
        const spot = `${screenX}|${screenY}|${buttons}`;
        if (active() && last.get(type) === spot) event.stopImmediatePropagation();
        last.set(type, spot);
      },
      true,
    );

  let nudged = false;
  page.addEventListener(
    "ratechange",
    (event) => {
      const off = Math.abs((event.target as HTMLMediaElement).playbackRate - 1);
      const ours = (off > 0 && off < 0.07) || (off === 0 && nudged);
      nudged = off > 0 && ours;
      if (ours && active()) event.stopImmediatePropagation();
    },
    true,
  );
}
