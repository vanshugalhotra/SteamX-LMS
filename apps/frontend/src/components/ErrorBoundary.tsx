import { Component, type ErrorInfo, type ReactNode } from 'react';
import { TriangleAlert } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { StateIcon } from '@/components/ui/state-icon';
import { PATHS } from '@/lib/paths';
import { usePageTitle } from '@/lib/use-page-title';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
}

/** A component, so that the class below can set the tab title through the hook. */
function CrashTitle() {
  usePageTitle('Something went wrong');
  return null;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('ErrorBoundary caught an error:', error, info.componentStack);
    // TODO: report to error tracking service (e.g. Sentry) in other PR
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen flex-col items-center justify-center gap-4 p-6 text-center">
          <CrashTitle />
          <StateIcon icon={TriangleAlert} className="bg-danger-tint text-danger-ink" plain />
          <h1 className="text-xl font-semibold">Something went wrong</h1>
          <p className="max-w-sm text-sm text-neutral-600">
            Something on this page stopped working. Reload the page to try again. If it keeps
            happening, contact support.
          </p>
          <div className="flex gap-3">
            <Button
              onClick={() => {
                window.location.reload();
              }}
            >
              Reload page
            </Button>
            <Button
              variant="secondary"
              onClick={() => {
                window.location.assign(PATHS.home);
              }}
            >
              Go to home
            </Button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
