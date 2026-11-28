import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { ContactSubmissionError, submitContact } from '../api/contact';
import {
  contactSchema,
  interestsByRegion,
  regionOptions,
  type ContactValues,
} from '../model/contact.schema';
import { ContactFormSection } from './ContactFormSection';
import { ContactInterestSelect } from './ContactInterestSelect';
import { ContactSuccess } from './ContactSuccess';

const chips =
  'cursor-pointer rounded-full border-2 border-coral-200 bg-white px-4 py-2 text-sm font-medium transition hover:-translate-y-0.5 hover:border-brand-navy focus-within:ring-4 focus-within:ring-ring/40 has-[:checked]:border-brand-navy has-[:checked]:bg-brand-navy has-[:checked]:text-white has-[:checked]:shadow-[3px_3px_0_0_var(--color-brand-secondary)]';

export function ContactForm() {
  const [submitted, setSubmitted] = useState(false);
  const [submitError, setSubmitError] = useState(false);
  const [submitErrorMessage, setSubmitErrorMessage] =
    useState('Something went wrong. Please try again.');
  const [sending, setSending] = useState(false);
  const [associated, setAssociated] =
    useState<'yes' | 'no' | undefined>(undefined);
  const [region, setRegion] = useState<ContactValues['region'] | undefined>(undefined);
  const [selectedInterests, setSelectedInterests] = useState<string[]>([]);

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    formState: { errors },
  } = useForm<ContactValues>({
    resolver: zodResolver(contactSchema),
    defaultValues: {
      name: '',
      email: '',
      phone: '',
      associatedWithInstitution: '',
      organisation: '',
      role: '',
      interests: [],
      message: '',
    },
  });

  const onSubmit = handleSubmit(async (values) => {
    setSending(true);
    setSubmitError(false);
    setSubmitErrorMessage('Something went wrong. Please try again.');
    try {
      await submitContact(values);
      setSubmitted(true);
    } catch (error) {
      setSubmitError(true);
      setSubmitErrorMessage(
        error instanceof ContactSubmissionError
          ? error.message
          : 'Something went wrong. Please try again.',
      );
    } finally {
      setSending(false);
    }
  });

  const resetForm = () => {
    reset();
    setAssociated(undefined);
    setRegion(undefined);
    setSelectedInterests([]);
    setSubmitted(false);
  };

  return (
    <div className="rounded-[28px] border-2 border-ink bg-white p-5 shadow-[7px_7px_0_0_var(--color-ink)] sm:p-8">
      {submitted ? (
        <ContactSuccess onReset={resetForm} />
      ) : (
        <form noValidate onSubmit={(event) => void onSubmit(event)} className="space-y-6">
          <ContactFormSection number={1} title="Your Details" accent="teal">
            <FormField label="Full Name *" error={errors.name?.message}>
              {(control) => (
                <Input {...control} {...register('name')} autoComplete="name" placeholder="Your full name" />
              )}
            </FormField>
            <div className="grid gap-0 sm:grid-cols-2 sm:gap-3">
              <FormField label="Email Address (optional)" error={errors.email?.message}>
                {(control) => (
                  <Input
                    {...control}
                    {...register('email')}
                    type="email"
                    autoComplete="email"
                    placeholder="you@example.com"
                  />
                )}
              </FormField>
              <FormField label="Phone Number (optional)" error={errors.phone?.message}>
                {(control) => (
                  <Input
                    {...control}
                    {...register('phone')}
                    type="tel"
                    autoComplete="tel"
                    placeholder="Include country code"
                  />
                )}
              </FormField>
            </div>
            {!errors.email && (
              <p className="rounded-xl bg-yellow-100 px-3.5 py-2 text-xs">
                Please provide at least one contact method.
              </p>
            )}
          </ContactFormSection>

          <ContactFormSection number={2} title="About You" accent="yellow">
            <fieldset>
              <legend className="mb-2 text-sm font-medium">
                Are you associated with an institution or organisation?
              </legend>
              <div className="flex gap-2">
                {(['yes', 'no'] as const).map((value) => (
                  <label key={value} className={chips}>
                    <input
                      {...register('associatedWithInstitution')}
                      className="sr-only"
                      type="radio"
                      value={value}
                      onChange={() => {
                        setAssociated(value);
                        setValue('associatedWithInstitution', value, {
                          shouldDirty: true,
                          shouldValidate: true,
                        });
                        setValue('role', '', { shouldDirty: true });
                        if (value === 'no') {
                          setValue('organisation', '', { shouldDirty: true });
                        }
                      }}
                    />
                    {value === 'yes' ? 'Yes' : 'No'}
                  </label>
                ))}
              </div>
            </fieldset>

            {associated === 'yes' && (
              <div className="mt-4">
                <FormField label="Institution / Organisation Name">
                  {(control) => (
                    <Input
                      {...control}
                      {...register('organisation')}
                      autoComplete="organization"
                    />
                  )}
                </FormField>
                <fieldset>
                  <legend className="mb-2 text-sm font-medium">Your Role</legend>
                  <div className="flex flex-wrap gap-2">
                    {[
                      'School Management',
                      'Principal',
                      'Administration',
                      'Teacher',
                      'Student',
                      'Other',
                    ].map((value) => (
                      <label key={value} className={chips}>
                        <input
                          {...register('role')}
                          className="sr-only"
                          type="radio"
                          value={value}
                        />
                        {value}
                      </label>
                    ))}
                  </div>
                </fieldset>
              </div>
            )}

            {associated === 'no' && (
              <fieldset className="mt-4">
                <legend className="mb-2 text-sm font-medium">Which describes you best?</legend>
                <div className="flex flex-wrap gap-2">
                  {['Parent', 'Guardian', 'Student', 'Educator', 'Other'].map((value) => (
                    <label key={value} className={chips}>
                      <input
                        {...register('role')}
                        className="sr-only"
                        type="radio"
                        value={value}
                      />
                      {value}
                    </label>
                  ))}
                </div>
              </fieldset>
            )}
          </ContactFormSection>

          <ContactFormSection number={3} title="Where Are You Based?" accent="coral">
            <fieldset>
              <legend className="sr-only">Where are you based?</legend>
              <div className="grid gap-2 sm:grid-cols-3">
                {regionOptions.map((option) => (
                  <label
                    key={option.value}
                    className="relative cursor-pointer rounded-xl border-2 border-coral-200 text-center focus-within:ring-4 focus-within:ring-ring/40 has-checked:border-ink has-checked:bg-teal-500 has-checked:shadow-[4px_4px_0_0_var(--color-ink)]"
                  >
                    <input
                      {...register('region')}
                      className="sr-only"
                      type="radio"
                      value={option.value}
                      onChange={() => {
                        setRegion(option.value);
                        setSelectedInterests([]);
                        setValue('region', option.value, { shouldValidate: true });
                        setValue('interests', [], { shouldValidate: true });
                      }}
                    />
                    <span className="block px-3 py-4 text-sm font-semibold">{option.label}</span>
                  </label>
                ))}
              </div>
            </fieldset>
            {errors.region && (
              <p className="mt-2 text-xs text-danger">{errors.region.message}</p>
            )}
          </ContactFormSection>

          <ContactFormSection number={4} title="What Are You Interested In?" accent="magenta">
            {!region ? (
              <p className="rounded-xl bg-coral-100 px-4 py-3 text-sm">
                Choose where you&apos;re based above and we&apos;ll show what&apos;s on offer.
              </p>
            ) : (
              <ContactInterestSelect
                setValue={setValue}
                interests={interestsByRegion[region]}
                selected={selectedInterests}
                onToggle={setSelectedInterests}
                error={errors.interests?.message}
              />
            )}
          </ContactFormSection>

          <ContactFormSection number={5} title="Anything Else?" accent="navy">
            <FormField label="Optional message">
              {(control) => (
                <Textarea
                  {...control}
                  {...register('message')}
                  rows={4}
                  placeholder="Tell us a little more…"
                />
              )}
            </FormField>
            {submitError && (
              <Alert className="mb-4">{submitErrorMessage}</Alert>
            )}
            <Button type="submit" variant="neo" size="lg" className="rounded-full" disabled={sending}>
              {sending ? 'Sending…' : 'Send message'}
            </Button>
          </ContactFormSection>
        </form>
      )}
    </div>
  );
}
