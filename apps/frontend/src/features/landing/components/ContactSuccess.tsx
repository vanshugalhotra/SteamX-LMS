import { Check } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface ContactSuccessProps {
  onReset: () => void;
}

export function ContactSuccess({ onReset }: ContactSuccessProps) {
  return (
    <div className="py-8 text-center">
      <div className="mx-auto grid size-22 place-items-center rounded-full border-2 border-ink bg-brand-accent shadow-[5px_5px_0_0_var(--color-ink)]">
        <Check className="size-11" strokeWidth={3} aria-hidden="true" />
      </div>
      <h2 className="mt-6 text-3xl font-semibold">Thank you for reaching out.</h2>
      <p className="mt-2">We look forward to connecting.</p>
      <p className="mt-5 font-semibold">STEAMX — Curiosity to Creation.</p>
      <Button type="button" variant="neo" className="mt-6 rounded-full" onClick={onReset}>
        Send another message
      </Button>
    </div>
  );
}
