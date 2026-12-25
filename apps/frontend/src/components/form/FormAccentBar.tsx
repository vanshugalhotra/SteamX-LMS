/** Thin bar in the logo's petal colours along the top of a card. */
export function FormAccentBar() {
  return (
    <span
      aria-hidden="true"
      className="pointer-events-none absolute inset-x-0 top-0 h-1 rounded-t-lg bg-logo-spectrum"
    />
  );
}
