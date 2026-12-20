/** Smooth scrolling unless the user asked the OS for reduced motion. */
export function scrollToElement(element: HTMLElement) {
  const reduce =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  element.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
}
