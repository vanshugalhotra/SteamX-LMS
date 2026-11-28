import { ContactForm } from '../components/ContactForm';
import { ContactIntro } from '../components/ContactIntro';
import { LandingLayout } from '../components/LandingLayout';

export function ContactPage() {
  return (
    <LandingLayout>
      <main className="grid flex-1 items-start gap-8 py-8 lg:grid-cols-[minmax(0,5fr)_minmax(440px,7fr)] lg:gap-12 lg:py-8">
        <ContactIntro />
        <ContactForm />
      </main>
    </LandingLayout>
  );
}
