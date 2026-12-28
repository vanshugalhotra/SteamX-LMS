import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Logo } from '@/components/Logo';
import gear from '@/assets/auth-gear.svg';
import planet from '@/assets/auth-planet.svg';
import './auth.css';

// CSS hides the scene at this width, so it is not downloaded there.
const NO_SCENE_QUERY = '(max-width: 900px)';

// Inlined, not an <img>: its built-in animations can only be stopped when it is in the DOM.
// The markup is our own static file, never user content. Loaded apart so the form is not held up.
function useScene() {
  const [scene, setScene] = useState<{ __html: string }>();

  useEffect(() => {
    let active = true;
    const narrow =
      typeof window.matchMedia === 'function' ? window.matchMedia(NO_SCENE_QUERY) : undefined;
    const load = () => {
      if (narrow?.matches) return;
      void import('@/assets/auth-illustration.svg?raw').then(
        (module) => {
          // Kept once set: a new object would restart the animations.
          if (active) setScene((current) => current ?? { __html: module.default });
        },
        () => undefined, // Decoration only: the page works without it.
      );
    };
    load();
    narrow?.addEventListener('change', load);
    return () => {
      active = false;
      narrow?.removeEventListener('change', load);
    };
  }, []);

  return scene;
}

/** Frame for the signed-out look: illustration behind everything, tagline left, form right. */
export function AuthLayout({ children }: { children: ReactNode }) {
  const sceneRef = useRef<HTMLDivElement>(null);
  const scene = useScene();

  // CSS stops its own animations for reduced motion; the SVG's built-in ones must be stopped here.
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const svg = sceneRef.current?.querySelector('svg');
    svg?.setCurrentTime(1);
    svg?.pauseAnimations();
  }, [scene]);

  return (
    <>
      <div className="auth-backdrop" aria-hidden="true">
        <div ref={sceneRef} dangerouslySetInnerHTML={scene} />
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
