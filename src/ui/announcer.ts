/**
 * Speaks short messages to screen readers through a polite live region.
 * The region is cleared first, so the same message twice is announced twice.
 */
export function createAnnouncer(region: HTMLElement): (text: string) => void {
  let timer: number | undefined;
  return (text: string) => {
    window.clearTimeout(timer);
    region.textContent = '';
    timer = window.setTimeout(() => (region.textContent = text), 50);
  };
}
