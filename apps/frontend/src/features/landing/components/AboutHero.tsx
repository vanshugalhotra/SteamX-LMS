import aboutUsImage from '@/assets/AboutUsImage.jpg';
import { ButtonLink } from '@/components/ui/button-link';
import { PATHS } from '@/lib/paths';

export function AboutHero() {
  return (
    <div className="pt-4">
        <section className="mb-12 grid items-center gap-8 md:grid-cols-2 md:gap-11">
          <div>
            <h1 className="text-4xl leading-[1.08] font-semibold tracking-tight md:text-6xl">
              The Future Needs More Than Technology.
            </h1>
            <p className="mt-5 text-xl leading-snug font-semibold md:text-2xl">
              It needs imagination, creativity, compassion, and the courage to make a difference.
            </p>
            <p className="mt-4 max-w-[34em] text-base leading-relaxed">
              At STEAMX, we help children explore ideas, build confidence, and develop the skills
              needed to shape a better future for people and the planet.
            </p>
            <ButtonLink
              to={PATHS.login}
              variant="neo"
              size="lg"
              className="mt-8 rounded-full"
            >
              Log in with SteamX ID
            </ButtonLink>
          </div>
          <figure className="overflow-hidden rounded-[28px] border-2 border-ink bg-white shadow-[6px_6px_0_0_var(--color-ink)]">
            <img
              src={aboutUsImage}
              width={1200}
              height={1200}
              fetchPriority="high"
              decoding="async"
              alt="A child imagining future possibilities through STEAM learning"
              className="h-full w-full object-cover"
            />
          </figure>
        </section>

        <section className="mb-12 grid gap-6 rounded-[28px] border-2 border-ink bg-white p-6 shadow-[7px_7px_0_0_var(--color-ink)] md:grid-cols-2 md:p-8">
          <p className="text-xl leading-snug font-semibold">
            At STEAMX, we believe every child has the potential to shape the world in their own way.
            We&apos;re here to help them discover it.
          </p>
          <p>
            We bring together science, technology, engineering, arts, mathematics, nature and
            humanity to make learning more creative, connected and meaningful.
          </p>
        </section>

        <section className="mb-12 grid items-center gap-8 rounded-[28px] border-2 border-ink bg-brand-navy p-6 text-white shadow-[7px_7px_0_0_var(--color-ink)] md:grid-cols-[3fr_2fr] md:p-8">
          <div>
            <h2 className="text-3xl font-bold leading-tight text-brand-accent">Born across borders</h2>
            <p className="mt-3 text-white/90">
              Born from a shared vision and brought to life across borders, STEAMX brings together
              people, ideas and perspectives from around the world. From North America to Asia,
              we&apos;re building a learning movement that knows no boundaries.
            </p>
          </div>
          <div aria-hidden="true" className="flex items-center justify-center">
            <span className="grid size-24 place-items-center rounded-full border-2 border-white bg-brand-secondary px-3 text-center text-sm font-semibold text-brand-navy">
              North America
            </span>
            <span className="relative h-1 flex-1 border-t-[3px] border-dashed border-brand-secondary">
              <span className="absolute top-1/2 left-1/2 size-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-brand-accent" />
            </span>
            <span className="grid size-24 place-items-center rounded-full border-2 border-white bg-brand-primary px-3 text-center text-sm font-semibold text-white">
              Asia
            </span>
          </div>
        </section>

        <p className="-rotate-1 mb-12 rounded-[28px] border-2 border-ink bg-brand-accent px-5 py-8 text-center text-xl font-bold leading-tight text-brand-navy shadow-[7px_7px_0_0_var(--color-ink)] md:text-3xl">
          Because education shouldn&apos;t just prepare children for the future. It should empower
          them to create it.
        </p>
    </div>
  );
}
