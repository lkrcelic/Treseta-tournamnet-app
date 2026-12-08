import type {Locator} from "@playwright/test";

// How the league's or tournament's name is drawn on a night's card of Početna (option C of long names, DECISIONS 143):
// - card: the card's height; slot: the height of the name's place (two lines of 28 px × 1.02, 57 px)
// - lines: how many lines of the name show; fontSize: its size
// - middle: the name sits in the middle of its place
// - cut: a line more than it shows, ending in "…"
// - accents: the boxes that clip the name leave the font's whole height above the first line (a capital's accent was
//   cut there)
// The name is found by its text; the place is the card's row it sits in, so a card without the place (the code before
// 143) measures its own name's height instead of failing to find it.
export async function nameOnCard(card: Locator, name: string) {
  return card.getByText(name, {exact: true}).evaluate((text) => {
    const section = text.closest("section") as HTMLElement;
    let slot = text;
    while (slot.parentElement && slot.parentElement !== section) slot = slot.parentElement;
    const clip = text.parentElement as HTMLElement;
    const box = clip.parentElement as HTMLElement;
    const s = slot.getBoundingClientRect();
    const c = clip.getBoundingClientRect();
    const room = parseFloat(getComputedStyle(clip).paddingTop) || 0;
    const fontSize = parseFloat(getComputedStyle(text).fontSize);
    const fontTop = text.getClientRects()[0].top;
    return {
      card: Math.round(section.getBoundingClientRect().height),
      slot: Math.round(s.height),
      lines: Math.round((c.height - room) / (fontSize * 1.02)),
      fontSize,
      middle: Math.abs(c.top + room + c.bottom - (s.top + s.bottom)) / 2 <= 1,
      cut: clip.scrollHeight - clip.clientHeight > fontSize / 2,
      accents: c.top <= fontTop && box.getBoundingClientRect().top <= fontTop,
    };
  });
}
