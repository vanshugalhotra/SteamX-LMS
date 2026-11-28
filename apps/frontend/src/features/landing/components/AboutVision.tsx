export function AboutVision() {
  return (
    <section className="mb-12 grid gap-5 lg:grid-cols-2">
      <article className="rounded-[28px] border-2 border-ink bg-brand-navy p-6 text-white shadow-[7px_7px_0_0_var(--color-ink)] md:p-8">
        <h2 className="text-3xl font-bold text-brand-secondary">Our Vision</h2>
        <p className="mt-4 text-xl font-semibold leading-snug">
          A generation that doesn&apos;t just adapt to the future, but has the imagination,
          confidence and compassion to shape it.
        </p>
        <p className="mt-4 text-white/90">
          Every child should have the opportunity to discover their potential, think independently,
          embrace new possibilities and contribute to a better future for people and the planet.
        </p>
      </article>

      <article className="rounded-[28px] border-2 border-ink bg-white p-6 shadow-[7px_7px_0_0_var(--color-ink)] md:p-8">
        <span
          aria-hidden="true"
          className="grid size-24 place-items-center rounded-full border-2 border-ink bg-brand-accent text-6xl font-bold italic text-brand-navy shadow-[5px_5px_0_0_var(--color-ink)]"
        >
          X
        </span>
        <h2 className="mt-5 text-3xl font-bold">Why STEAMX?</h2>
        <p className="mt-3 text-xl font-semibold leading-snug">
          The X represents the intersection: where disciplines meet, ideas connect and new
          possibilities emerge.
        </p>
        <p className="mt-3">
          The greatest discoveries happen when we look beyond boundaries and bring different ways
          of thinking together.
        </p>
      </article>
    </section>
  );
}
