import { BackLink } from '@/components/ui/back-link';
import { Breadcrumb } from '@/components/ui/breadcrumb';
import { Tabs } from '@/components/ui/tabs';
import { PATHS } from '@/lib/paths';
import { Demo, GallerySection, State, StateGrid } from './gallery-layout';

const TABS = [
  {
    value: 'students',
    label: 'Students',
    content: <p className="text-sm text-neutral-700">32 students are enrolled in Grade 7 A.</p>,
  },
  {
    value: 'lessons',
    label: 'Lessons',
    content: <p className="text-sm text-neutral-700">4 of 12 lessons are released.</p>,
  },
  {
    value: 'assignments',
    label: 'Assignments',
    content: <p className="text-sm text-neutral-700">2 assignments are waiting for grading.</p>,
  },
  { value: 'reports', label: 'Reports', content: null, disabled: true },
];

export function NavigationSection() {
  return (
    <GallerySection id="navigation" title="Navigation">
      <Demo title="Tabs (last tab disabled; use arrow keys to move)">
        <Tabs label="Class sections" items={TABS} />
      </Demo>
      <Demo title="Breadcrumb and back link">
        <StateGrid className="lg:grid-cols-3">
          <State label="Two levels">
            <Breadcrumb
              items={[
                { label: 'Schools', to: PATHS.devGallery },
                { label: 'Delhi Public School, Bengaluru' },
              ]}
            />
          </State>
          <State label="Three levels">
            <Breadcrumb
              items={[
                { label: 'Courses', to: PATHS.devGallery },
                { label: 'Robotics Foundations', to: PATHS.devGallery },
                { label: 'Lesson 3: Sensors and motors' },
              ]}
            />
          </State>
          <State label="Back link">
            <BackLink to={PATHS.devGallery}>Back to students</BackLink>
          </State>
        </StateGrid>
      </Demo>
    </GallerySection>
  );
}
