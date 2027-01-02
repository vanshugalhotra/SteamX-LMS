import { Alert } from '@/components/ui/alert';

/** Shown in place of a PDF or video viewer whose code could not be downloaded. */
export function ViewerLoadError() {
  return (
    <Alert title="This file couldn't be opened">
      The app may have been updated, or you may be offline. Save any changes, then reload the page.
    </Alert>
  );
}
