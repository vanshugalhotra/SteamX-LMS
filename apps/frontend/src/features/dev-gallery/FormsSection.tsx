import { useState } from 'react';
import { ListToolbar, SearchBox } from '@/components/list/ListToolbar';
import { Checkbox, Radio } from '@/components/ui/choice';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { NewPasswordInput } from '@/components/ui/new-password-input';
import { PasswordInput } from '@/components/ui/password-input';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { Select } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { Demo, GallerySection, State, StateGrid } from './gallery-layout';
import { SampleForm } from './SampleForm';

type StatusFilter = 'all' | 'active' | 'inactive';
type Audience = 'STUDENT' | 'TEACHER';

const FILTERS: { value: StatusFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'active', label: 'Active' },
  { value: 'inactive', label: 'Inactive' },
];

export function FormsSection() {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<StatusFilter>('all');
  const [audience, setAudience] = useState<Audience>('STUDENT');
  const [newPassword, setNewPassword] = useState('Mango-river');
  const [notify, setNotify] = useState(true);

  return (
    <GallerySection
      id="forms"
      title="Form controls"
      description="Controls are 44px tall. Errors say how to fix the problem and sit under the field."
    >
      <Demo title="Complete form: sections, required, help, error, read-only, sticky save bar (press Create student to see saving)">
        <SampleForm />
      </Demo>

      <Demo title="Input">
        <StateGrid>
          <State label="Default">
            <Input aria-label="Student name" placeholder="e.g. Diya Patel" />
          </State>
          <State label="Hover">
            <Input aria-label="Student name" placeholder="e.g. Diya Patel" data-preview="hover" />
          </State>
          <State label="Focus">
            <Input aria-label="Student name" defaultValue="Diya" data-preview="focus" />
          </State>
          <State label="Invalid">
            <Input aria-label="Roll number" defaultValue="7A-" aria-invalid />
          </State>
          <State label="Disabled">
            <Input aria-label="School" defaultValue="Delhi Public School, Bengaluru" disabled />
          </State>
          <State label="Read-only">
            <Input aria-label="SteamX ID" defaultValue="STX-7A-0142" readOnly />
          </State>
        </StateGrid>
      </Demo>

      <Demo title="Form field: label, help and error" className="grid gap-x-8 md:grid-cols-2">
        <FormField label="Full name" help="As it should appear on the login slip.">
          {(control) => <Input {...control} defaultValue="Ishaan Reddy" />}
        </FormField>
        <FormField
          label="Email address"
          error="Enter an email address like name@school.edu.in, or leave it blank."
        >
          {(control) => <Input {...control} defaultValue="ishaan.reddy@" />}
        </FormField>
        <FormField label="Notes for the teacher">
          {(control) => (
            <Textarea {...control} placeholder="Anything the teacher should know before class" />
          )}
        </FormField>
        <FormField label="Notes (disabled)">
          {(control) => <Textarea {...control} defaultValue="Locked after grading." disabled />}
        </FormField>
        <FormField label="Class">
          {(control) => (
            <Select {...control} defaultValue="7a" className="w-full">
              <option value="7a">Grade 7, section A</option>
              <option value="7b">Grade 7, section B</option>
              <option value="8a">Grade 8, section A</option>
            </Select>
          )}
        </FormField>
        <FormField label="Class (disabled)">
          {(control) => (
            <Select {...control} disabled className="w-full">
              <option>Grade 7, section A</option>
            </Select>
          )}
        </FormField>
        <FormField label="Current password">
          {(control) => <PasswordInput {...control} defaultValue="Kite-sunrise-7" />}
        </FormField>
        <FormField label="New password for Ananya Iyer">
          {(control) => (
            <NewPasswordInput
              {...control}
              value={newPassword}
              onValueChange={setNewPassword}
              allowGenerate
            />
          )}
        </FormField>
      </Demo>

      <Demo title="Checkbox, radio and switch" className="grid gap-8 md:grid-cols-3">
        <div className="flex flex-col">
          <Checkbox label="Unchecked" />
          <Checkbox label="Checked" defaultChecked />
          <Checkbox label="Indeterminate (some rows selected)" indeterminate />
          <Checkbox label="Focus" data-preview="focus" />
          <Checkbox label="Disabled" disabled />
          <Checkbox
            label="Email me when work is submitted"
            description="At most one email a day."
            defaultChecked
          />
        </div>
        <fieldset>
          <legend className="text-sm font-medium">Who can see this lesson?</legend>
          <Radio name="gallery-audience" label="Students and teachers" defaultChecked />
          <Radio name="gallery-audience" label="Teachers only" />
          <Radio name="gallery-audience" label="Nobody yet (draft)" disabled />
        </fieldset>
        <div className="flex flex-col">
          <Switch label="Off" />
          <Switch
            label={notify ? 'On' : 'Off (toggled)'}
            checked={notify}
            onCheckedChange={setNotify}
          />
          <Switch label="Disabled off" disabled />
          <Switch label="Disabled on" disabled defaultChecked />
        </div>
      </Demo>

      <Demo title="Search, filters and segmented control" className="space-y-6">
        <div className="flex flex-wrap items-center gap-4">
          <SearchBox
            value={search}
            onChange={setSearch}
            label="Search students"
            placeholder="Search by name or SteamX ID"
            iconPosition="start"
          />
          <ListToolbar
            filters={FILTERS}
            filter={filter}
            onFilterChange={setFilter}
            filterLabel="Filter by status"
          />
          <ListToolbar
            filters={FILTERS}
            filter={filter}
            onFilterChange={setFilter}
            filterLabel="Filter by status (segmented)"
            variant="segmented"
          />
        </div>
        <StateGrid className="lg:grid-cols-3">
          <State label="Segmented control">
            <SegmentedControl
              label="Audience"
              options={[
                { value: 'STUDENT', label: 'Students' },
                { value: 'TEACHER', label: 'Teachers only' },
              ]}
              value={audience}
              onChange={setAudience}
            />
          </State>
          <State label="Disabled">
            <SegmentedControl
              label="Audience"
              options={[
                { value: 'STUDENT', label: 'Students' },
                { value: 'TEACHER', label: 'Teachers only' },
              ]}
              value="STUDENT"
              onChange={() => undefined}
              disabled
            />
          </State>
        </StateGrid>
      </Demo>
    </GallerySection>
  );
}
