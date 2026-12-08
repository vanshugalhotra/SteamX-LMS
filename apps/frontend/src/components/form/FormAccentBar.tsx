export function FormAccentBar({ segmented = false }: { segmented?: boolean }) {
  return (
    <span
      aria-hidden="true"
      className="pointer-events-none absolute inset-x-0 top-0 flex h-1 overflow-hidden rounded-t-2xl"
    >
      {segmented ? (
        <>
          <span className="flex-1 bg-magenta-500" />
          <span className="flex-1 bg-yellow-500" />
          <span className="flex-1 bg-teal-500" />
          <span className="flex-1 bg-coral-500" />
        </>
      ) : (
        <span
          className="w-full"
          style={{
            backgroundImage:
              'linear-gradient(90deg, #ff9a1f, var(--color-brand-primary), #ed2b91, #9b2bff, #2364ff, #00cce8)',
          }}
        />
      )}
    </span>
  );
}
