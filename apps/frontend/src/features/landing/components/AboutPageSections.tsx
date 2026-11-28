import { Link } from 'react-router';
import { PATHS } from '@/lib/paths';
import { cn } from '@/lib/utils';
import { AboutSectionHeading } from './AboutSectionHeading';
import { beliefs, programmes } from '../model/about-content';

export function AboutBeliefs() {
  return (
    <section className="mb-12">
      <AboutSectionHeading
        title="What We Believe"
        subtitle="We believe in nurturing the whole individual, not just developing skills."
        dot="coral"
      />
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-6">
        {beliefs.map((belief, index) => (
          <article
            key={belief.title}
            className={cn(
              'rounded-3xl border-2 border-ink p-5 shadow-[5px_5px_0_0_var(--color-ink)] transition hover:-translate-y-1 lg:col-span-2',
              belief.surface,
              belief.dark ? 'text-white' : '',
              index >= 3 && 'lg:col-span-3',
            )}
          >
            <span
              aria-hidden="true"
              className={cn(
                'grid size-12 place-items-center rounded-full border-2 border-ink text-xl font-bold',
                belief.accent,
              )}
            >
              {belief.symbol}
            </span>
            <h3 className="mt-4 text-xl font-semibold">{belief.title}</h3>
            <p className="mt-1 text-sm">{belief.description}</p>
          </article>
        ))}
      </div>
    </section>
  );
}

export function AboutProgrammes() {
  return (
    <section className="mb-12">
      <AboutSectionHeading
        title="What We Do"
        subtitle="We create hands-on, interdisciplinary learning experiences that connect knowledge with the world around us."
        dot="yellow"
      />
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {programmes.map((programme) => {
          const Icon = programme.icon;
          const custom = programme.title === 'Made around you';
          return (
            <article
              key={programme.title}
              className={cn(
                'rounded-3xl border-2 border-ink p-5 shadow-[5px_5px_0_0_var(--color-ink)]',
                custom ? 'border-dashed bg-yellow-100 shadow-none' : 'bg-white',
              )}
            >
              <span
                aria-hidden="true"
                className={cn(
                  'grid size-12 place-items-center rounded-full border-2 border-ink',
                  programme.accent,
                  programme.iconInk,
                )}
              >
                <Icon className="size-6" strokeWidth={2} />
              </span>
              <h3 className="mt-4 text-xl font-semibold">{programme.title}</h3>
              <p className="mt-1 text-sm">{programme.description}</p>
            </article>
          );
        })}
      </div>
    </section>
  );
}

export function AboutBeyondClassroom() {
  return (
    <section className="mb-12">
      <AboutSectionHeading
        title="Learning Beyond the Classroom"
        subtitle="We believe the future of education will be more flexible, personalised and self-directed."
        dot="teal"
      />
      <div className="grid items-stretch gap-5 lg:grid-cols-[7fr_5fr]">
        <article className="rounded-[28px] border-2 border-ink bg-white p-6 shadow-[7px_7px_0_0_var(--color-ink)] md:p-8">
          <p className="text-xl font-semibold leading-snug">
            That&apos;s why we&apos;re developing our own learning software to support students as
            they explore concepts, follow their curiosity and learn at their own pace.
          </p>
          <p className="mt-4">
            Designed with schools, educators, homeschooling families and independent learners in
            mind, our platform aims to make meaningful, hands-on learning more accessible beyond
            traditional classroom settings.
          </p>
          <p className="mt-3">
            Our platform supports students and the adults guiding their learning, making it easier
            to navigate new subjects, access learning resources and embrace independent exploration.
          </p>
          <div className="mt-6 flex flex-wrap gap-2">
            {['Schools', 'Educators', 'Homeschooling families', 'Independent learners'].map(
              (item) => (
                <span
                  key={item}
                  className="rounded-full border-2 border-brand-navy bg-brand-navy px-4 py-2 text-sm font-medium text-white shadow-[3px_3px_0_0_var(--color-brand-secondary)]"
                >
                  {item}
                </span>
              ),
            )}
          </div>
        </article>
        <div className="grid content-start gap-5">
          <article className="rounded-3xl border-2 border-ink bg-coral-100 p-5">
            <h3 className="font-semibold">Learning shouldn&apos;t be limited by</h3>
            <div className="mt-4 flex flex-wrap gap-2">
              {['a classroom', 'a timetable', 'a one-size-fits-all approach'].map((item) => (
                <span
                  key={item}
                  className="rounded-full border-2 border-ink bg-white px-4 py-2 text-sm font-medium line-through decoration-brand-primary decoration-[3px]"
                >
                  {item}
                </span>
              ))}
            </div>
          </article>
          <p className="rounded-3xl border-2 border-ink bg-brand-accent p-6 text-xl font-bold leading-snug text-brand-navy shadow-[5px_5px_0_0_var(--color-ink)] md:text-2xl">
            We aren&apos;t just introducing new subjects. We&apos;re exploring new ways to learn.
          </p>
        </div>
      </div>
    </section>
  );
}

export function AboutClosing() {
  return (
    <section className="mb-7 rounded-[28px] border-2 border-ink bg-brand-secondary px-5 py-10 text-center text-brand-navy shadow-[7px_7px_0_0_var(--color-ink)] md:px-10">
      <h2 className="mx-auto max-w-180 text-3xl leading-tight font-semibold tracking-tight md:text-5xl">
        Because the future belongs to those who can think, create and care.
      </h2>
      <Link
        to={PATHS.contact}
        className="mt-6 inline-flex h-14 items-center justify-center rounded-full border-2 border-ink bg-white px-8 text-base font-semibold text-ink shadow-[5px_5px_0_0_var(--color-ink)] transition hover:translate-x-0.5 hover:translate-y-0.5"
      >
        Get in touch
      </Link>
      <p className="mt-5 font-semibold">STEAMX — Curiosity to Creation.</p>
    </section>
  );
}
