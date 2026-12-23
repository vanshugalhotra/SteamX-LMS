/**
 * Lets one link cover its whole row or card. The row needs `relative isolate`, and its own buttons
 * need `relative z-10` to stay clickable.
 */
export const stretchedLinkClass =
  "block outline-none after:absolute after:inset-0 after:rounded-lg after:content-[''] focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-ring";
