import type { ReactNode } from 'react';
import { Logo } from '@/components/Logo';
import { AuthScene } from './AuthScene';
import './auth.css';

/** Frame for the sign-in and change-password pages: the picture fills the page (on small screens, the top) and the form is on a card. */
export function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="relative flex min-h-screen flex-col bg-white lg:flex-row lg:items-center lg:justify-end">
      <AuthScene className="h-52 w-full shrink-0 sm:aspect-2/1 sm:h-auto lg:fixed lg:inset-0 lg:aspect-auto lg:h-full" />
      <main className="relative flex w-full justify-center lg:mr-[max(2rem,6vw)] lg:w-110 lg:py-4 xl:w-130">
        <div className="w-full max-w-130 bg-white px-5 py-8 sm:px-10 lg:rounded-lg lg:py-7 lg:shadow-overlay">
          <Logo className="mb-4 -ml-1 w-52" />
          {children}
        </div>
      </main>
    </div>
  );
}
