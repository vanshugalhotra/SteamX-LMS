/** Thin bar along the top of a form card. Segmented shows the four logo category hues. */
export function FormAccentBar({ segmented = false }: { segmented?: boolean }) {
  return (
    <span
      aria-hidden="true"
      className="pointer-events-none absolute inset-x-0 top-0 flex h-1 overflow-hidden rounded-t-lg"
    >
      {segmented ? (
        <>
          <span className="flex-1 bg-magenta-500" />
          <span className="flex-1 bg-yellow-500" />
          <span className="flex-1 bg-teal-500" />
          <span className="flex-1 bg-coral-500" />
        </>
      ) : (
        <span className="w-full bg-primary" />
      )}
    </span>
  );
}
