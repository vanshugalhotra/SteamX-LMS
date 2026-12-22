/** Realistic sample records for the gallery (guide section 8: no "Item 1" or lorem ipsum). */
export interface SampleStudent {
  id: string;
  name: string;
  steamxId: string;
  className: string;
  course: string;
  progress: number;
  active: boolean;
}

export const SAMPLE_STUDENTS: SampleStudent[] = [
  {
    id: '1',
    name: 'Aarav Sharma',
    steamxId: 'STX-7A-0142',
    className: 'Grade 7 A',
    course: 'Robotics Foundations',
    progress: 82,
    active: true,
  },
  {
    id: '2',
    name: 'Diya Patel',
    steamxId: 'STX-7A-0143',
    className: 'Grade 7 A',
    course: 'Introduction to Python',
    progress: 45,
    active: true,
  },
  {
    id: '3',
    name: 'Ishaan Reddy',
    steamxId: 'STX-7B-0201',
    className: 'Grade 7 B',
    course: 'Electronics with Arduino',
    progress: 100,
    active: true,
  },
  {
    id: '4',
    name: 'Ananya Iyer',
    steamxId: 'STX-8A-0310',
    className: 'Grade 8 A',
    course: 'Design Thinking',
    progress: 12,
    active: false,
  },
  {
    id: '5',
    name: 'Kabir Singh',
    steamxId: 'STX-8A-0311',
    className: 'Grade 8 A',
    course: 'Coding with Scratch',
    progress: 67,
    active: true,
  },
];
