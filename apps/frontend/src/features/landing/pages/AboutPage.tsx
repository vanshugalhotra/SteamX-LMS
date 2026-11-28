import { AboutHero } from '../components/AboutHero';
import {
  AboutBeliefs,
  AboutBeyondClassroom,
  AboutClosing,
  AboutProgrammes,
} from '../components/AboutPageSections';
import { AboutVision } from '../components/AboutVision';
import { LandingLayout } from '../components/LandingLayout';

export function AboutPage() {
  return (
    <LandingLayout>
      <AboutHero />
      <main>
        <AboutBeliefs />
        <AboutProgrammes />
        <AboutBeyondClassroom />
        <AboutVision />
        <AboutClosing />
      </main>
    </LandingLayout>
  );
}
