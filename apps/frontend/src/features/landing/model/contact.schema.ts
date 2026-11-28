import { z } from 'zod';

export const regionOptions = [
  { value: 'india', label: 'India' },
  { value: 'north-america', label: 'Canada / United States' },
  { value: 'world', label: 'Rest of the World' },
] as const;

export const interestsByRegion = {
  india: [
    'Composite Skill Lab',
    'Mechatronics / Robotics / AI',
    'Climate & Sustainability',
    'Entrepreneurship',
    'Aerospace / Drone Technology',
    'School Programmes & Partnerships',
    'Workshops & Educational Programmes',
    'Homeschooling',
    'Collaborations',
    'General Enquiry',
  ],
  'north-america': [
    'School Programmes & Partnerships',
    'Workshops & Educational Programmes',
    'School Board Collaborations',
    'Teacher Modules',
    'Self-Directed Student Modules',
    'Homeschooling',
    'General Enquiry',
  ],
  world: [
    'School Programmes & Partnerships',
    'Teacher Modules',
    'Self-Directed Student Modules',
    'Homeschooling',
    'General Enquiry',
  ],
} as const;

export const contactSchema = z
  .object({
    name: z.string().trim().min(1, 'Please tell us your name.'),
    email: z.email('That email address does not look right.').or(z.literal('')),
    phone: z.string().trim(),
    associatedWithInstitution: z.enum(['yes', 'no']).or(z.literal('')).optional(),
    organisation: z.string().trim().optional(),
    role: z.string().trim().optional(),
    region: z.enum(['india', 'north-america', 'world']),
    interests: z.array(z.string()).min(1, 'Select at least one interest.'),
    message: z.string().trim().optional(),
  })
  .superRefine((values, ctx) => {
    if (!values.email && !values.phone) {
      ctx.addIssue({
        code: 'custom',
        path: ['email'],
        message: 'Please provide an email address or phone number.',
      });
    }
  });

export type ContactValues = z.infer<typeof contactSchema>;
