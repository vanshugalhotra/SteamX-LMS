import { useEffect, useRef } from 'react';
import { Check } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ButtonLink } from '@/components/ui/button-link';
import { EmptyState } from '@/components/ui/empty-state';
import { PATHS } from '@/lib/paths';

interface UploadDoneProps {
  assetId: string;
  title: string;
  onUploadAnother: () => void;
}

/** Takes the place of the form once the asset is ready. */
export function UploadDone({ assetId, title, onUploadAnother }: UploadDoneProps) {
  const ref = useRef<HTMLDivElement>(null);

  // The form had the focus and is gone.
  useEffect(() => {
    ref.current?.focus();
  }, []);

  return (
    <div ref={ref} tabIndex={-1} className="outline-none">
      <EmptyState
        icon={Check}
        iconClass="bg-success-tint text-success-ink"
        heading="h2"
        title="Your asset is ready"
        description={`“${title}” is in the library. You can add it to lessons now.`}
        action={
          <div className="flex flex-wrap justify-center gap-3">
            <ButtonLink to={PATHS.admin.assets} variant="secondary">
              Back to library
            </ButtonLink>
            <ButtonLink to={PATHS.admin.assetView(assetId)} variant="secondary">
              View asset
            </ButtonLink>
            <Button type="button" onClick={onUploadAnother}>
              Upload another
            </Button>
          </div>
        }
      />
    </div>
  );
}
