import { useEffect, useRef, type ReactNode } from 'react';
import { Logo } from '@/components/Logo';
import gear from '@/assets/auth-gear.svg';
import illustration from '@/assets/auth-illustration.svg?raw';
import planet from '@/assets/auth-planet.svg';
import './auth.css';

// Inlined, not an <img>: its built-in animations can only be stopped when it is in the DOM.
// The markup is our own static file, never user content.
const SCENE = { __html: illustration };

/** Frame for the signed-out look: illustration behind everything, tagline left, form right. */
export function AuthLayout({ children }: { children: ReactNode }) {
  const sceneRef = useRef<HTMLDivElement>(null);

  // CSS stops its own animations for reduced motion; the SVG's built-in ones must be stopped here.
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const scene = sceneRef.current?.querySelector('svg');
    scene?.setCurrentTime(1);
    scene?.pauseAnimations();
  }, []);

  return (
    <>
      <div className="auth-backdrop" aria-hidden="true">
        <div ref={sceneRef} dangerouslySetInnerHTML={SCENE} />
        <img src={planet} alt="" className="auth-planet" />
        <img src={gear} alt="" className="auth-gear" />
      </div>

      <div className="auth-page">
        <aside className="auth-intro" aria-label="About SteamX">
          <Logo className="auth-logo" />
          <p className="auth-tagline">Explore, learn and create together.</p>
        </aside>
        <main className="auth-main">
          <div className="auth-form-wrap">
            <Logo className="auth-logo" />
            {children}
          </div>
        </main>
      </div>
    </>
  );
}
