import type { LucideIcon } from 'lucide-react';
import { Bot, FlaskConical, Leaf, Lightbulb, Plane, WalletCards } from 'lucide-react';

export interface AboutBelief {
  title: string;
  description: string;
  symbol: string;
  surface: string;
  accent: string;
  dark?: boolean;
}

export interface AboutProgramme {
  title: string;
  description: string;
  icon: LucideIcon;
  accent: string;
  iconInk?: string;
}

export const beliefs: AboutBelief[] = [
  {
    title: 'Curiosity',
    description: 'Encourage questions, exploration and independent thinking.',
    symbol: '?',
    surface: 'bg-white',
    accent: 'bg-brand-primary',
  },
  {
    title: 'Creativity',
    description: 'Make room for imagination, art, design and self-expression.',
    symbol: '✎',
    surface: 'bg-brand-accent',
    accent: 'bg-brand-navy text-white',
  },
  {
    title: 'Connection',
    description: 'Bring together disciplines, ideas, cultures and perspectives.',
    symbol: '⇄',
    surface: 'bg-brand-secondary',
    accent: 'bg-brand-navy text-white',
  },
  {
    title: 'Responsibility',
    description: 'Foster empathy, environmental awareness and care for our shared world.',
    symbol: '♥',
    surface: 'bg-coral-300',
    accent: 'bg-brand-tertiary',
  },
  {
    title: 'Potential',
    description:
      'Help every child discover their strengths, build confidence and find their own path.',
    symbol: '★',
    surface: 'bg-brand-navy',
    accent: 'bg-brand-accent text-brand-navy',
    dark: true,
  },
];

export const programmes: AboutProgramme[] = [
  {
    title: 'Composite Skill Labs',
    description:
      'Integrated spaces where students explore, experiment and build practical skills across disciplines.',
    icon: FlaskConical,
    accent: 'bg-brand-primary',
  },
  {
    title: 'Mechatronics, Robotics & AI',
    description: 'Bringing intelligent systems, automation and engineering to life.',
    icon: Bot,
    accent: 'bg-brand-navy',
  },
  {
    title: 'Climate & Sustainability',
    description:
      'Exploring environmental challenges and creating solutions for a more sustainable world.',
    icon: Leaf,
    accent: 'bg-brand-secondary',
    iconInk: 'text-brand-navy',
  },
  {
    title: 'Entrepreneurship & Financial Literacy',
    description:
      'Developing initiative, problem-solving, financial awareness and an understanding of how ideas become impact.',
    icon: WalletCards,
    accent: 'bg-brand-accent',
    iconInk: 'text-brand-navy',
  },
  {
    title: 'Aerospace & Drone Technology',
    description: 'Discovering flight, space, design and the engineering behind them.',
    icon: Plane,
    accent: 'bg-brand-tertiary',
  },
  {
    title: 'Made around you',
    description:
      'Beyond these areas, we develop customised learning experiences, creative projects and programmes shaped around the needs of schools, communities and learners.',
    icon: Lightbulb,
    accent: 'bg-white',
  },
];
