import { useEffect, useState } from 'react';
import { FormActions } from '@/components/form/FormActions';
import { FormSection } from '@/components/form/FormSection';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';

const FAKE_SAVE_MS = 1500;

/** A full "Add student" form showing every field state together, as pages will use it. */
export function SampleForm() {
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!busy) return;
    const timer = window.setTimeout(() => {
      setBusy(false);
    }, FAKE_SAVE_MS);
    return () => {
      window.clearTimeout(timer);
    };
  }, [busy]);

  return (
    <form
      className="rounded-lg border border-border bg-white p-4 sm:p-6"
      onSubmit={(event) => {
        event.preventDefault();
        setBusy(true);
      }}
    >
      <FormSection title="Student details" description="Shown on the login slip and class lists.">
        <div className="grid grid-cols-1 gap-x-6 sm:grid-cols-6">
          <div className="sm:col-span-3">
            <FormField label="Full name" required>
              {(control) => <Input {...control} defaultValue="Ananya Iyer" disabled={busy} />}
            </FormField>
          </div>
          <div className="sm:col-span-3">
            <FormField
              label="Roll number"
              required
              error="Roll number must be 1 to 6 digits, for example 142."
            >
              {(control) => <Input {...control} defaultValue="14A" disabled={busy} />}
            </FormField>
          </div>
          <div className="sm:col-span-3">
            <FormField label="School">
              {(control) => (
                <Input {...control} defaultValue="Delhi Public School, Bengaluru" readOnly />
              )}
            </FormField>
          </div>
          <div className="sm:col-span-3">
            <FormField label="Class" required>
              {(control) => (
                <Select {...control} defaultValue="7a" className="w-full" disabled={busy}>
                  <option value="7a">Grade 7, section A</option>
                  <option value="7b">Grade 7, section B</option>
                </Select>
              )}
            </FormField>
          </div>
        </div>
      </FormSection>
      <FormSection title="Contact">
        <div className="grid grid-cols-1 gap-x-6 sm:grid-cols-6">
          <div className="sm:col-span-3">
            <FormField label="Parent email" help="We only use this for password resets.">
              {(control) => (
                <Input {...control} type="email" placeholder="name@example.com" disabled={busy} />
              )}
            </FormField>
          </div>
          <div className="sm:col-span-6">
            <FormField label="Notes for the teacher">
              {(control) => (
                <Textarea
                  {...control}
                  placeholder="Anything the teacher should know before class"
                  disabled={busy}
                />
              )}
            </FormField>
          </div>
        </div>
      </FormSection>
      <FormActions
        busy={busy}
        submitLabel="Create student"
        onCancel={() => undefined}
        showRequiredNote
      />
    </form>
  );
}
