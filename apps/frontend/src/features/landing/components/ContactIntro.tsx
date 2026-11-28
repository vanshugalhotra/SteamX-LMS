const steamSteps = [
  ['S', 'Science', 'bg-brand-primary'],
  ['T', 'Technology', 'bg-brand-navy'],
  ['E', 'Engineering', 'bg-brand-secondary'],
  ['A', 'Arts', 'bg-brand-accent'],
  ['M', 'Maths', 'bg-magenta-500'],
] as const;

export function ContactIntro() {
  return (
    <section className="lg:sticky lg:top-8">
      <h1 className="text-5xl leading-[1.05] font-semibold tracking-tight md:text-7xl">
        Let&apos;s connect
      </h1>
      <p className="mt-5 max-w-[24ch] text-xl font-semibold leading-tight">
        Something brought you here. Let&apos;s take it from there.
      </p>
      <p className="mt-3 max-w-[42ch] text-base">
        Interested in bringing STEAMX to your school, exploring our programmes, collaborating with
        us or simply learning more? Get in touch.
      </p>

      <ul aria-hidden="true" className="mt-8 flex max-w-md flex-wrap gap-3">
        {steamSteps.map(([letter, label, color]) => (
          <li
            key={label}
            className="flex -rotate-2 items-center gap-2 rounded-full border-2 border-ink bg-white py-1.5 pr-4 pl-1.5 text-sm font-semibold shadow-[3px_3px_0_0_var(--color-ink)] first:rotate-0 even:rotate-2"
          >
            <span className={`grid size-9 place-items-center rounded-full text-white ${color}`}>
              {letter}
            </span>
            {label}
          </li>
        ))}
      </ul>
    </section>
  );
}
