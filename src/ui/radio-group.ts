const STEP: Record<string, number> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };

type ValueOf = (button: HTMLElement) => string | undefined;
const byDataValue: ValueOf = (b) => b.dataset.value;

/**
 * Makes a set of buttons behave as a radio group: one Tab stop, arrow keys (and Home/End)
 * move the selection, Space/Enter or a click selects. Laid out as a grid of `columns`,
 * Up and Down move by a row.
 */
export function initRadioGroup(
  buttons: readonly HTMLElement[],
  onSelect: (value: string) => void,
  valueOf: ValueOf = byDataValue,
  columns = 1,
): void {
  const step = (key: string) =>
    columns > 1 && (key === 'ArrowUp' || key === 'ArrowDown') ? STEP[key] * columns : STEP[key];
  const select = (button: HTMLElement) => {
    const value = valueOf(button);
    if (value !== undefined) onSelect(value);
  };

  buttons.forEach((button, i) => {
    button.addEventListener('click', () => select(button));
    button.addEventListener('keydown', (event) => {
      let next: number | null = null;
      if (event.key in STEP) next = (i + step(event.key) + buttons.length) % buttons.length;
      else if (event.key === 'Home') next = 0;
      else if (event.key === 'End') next = buttons.length - 1;
      if (next === null) return;
      event.preventDefault();
      buttons[next].focus();
      select(buttons[next]);
    });
  });
}

/** Shows `value` as the checked radio and makes it the group's Tab stop. */
export function renderRadioGroup(buttons: readonly HTMLElement[], value: string, valueOf: ValueOf = byDataValue): void {
  for (const button of buttons) {
    const checked = valueOf(button) === value;
    button.classList.toggle('active', checked);
    button.setAttribute('aria-checked', String(checked));
    button.tabIndex = checked ? 0 : -1;
  }
}
