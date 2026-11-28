import type { ReactNode } from 'react';
import { LandingDecor } from '../LandingDecor';
import { LandingNavbar } from '../LandingNavbar';

interface LandingLayoutProps {
  children: ReactNode;
  footer?: boolean;
}

export function LandingLayout({ children, footer = true }: LandingLayoutProps) {
  return (
    <div className="relative min-h-svh overflow-x-clip bg-coral-200 text-coral-900">
      <LandingDecor />
      <div className="relative z-10 mx-auto flex min-h-svh w-full max-w-300 flex-col px-4 py-6 sm:px-6 md:px-10">
        <LandingNavbar />
        {children}
        {footer && (
          <footer className="pb-5 text-center text-xs text-coral-900/70">© 2026 STEAMX</footer>
        )}
      </div>
    </div>
  );
}
