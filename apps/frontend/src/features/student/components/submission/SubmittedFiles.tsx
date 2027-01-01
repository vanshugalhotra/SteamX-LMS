import { openInNewTab } from '@/lib/open-in-new-tab';
import { useState } from 'react';
import { Download } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ActionError, type ActionFailure } from '@/components/ui/error-state';
import { fetchStudentSubmissionFileDownload } from '../../api/api';
import type { StudentAssignmentSubmission } from '../../model/types';

export function SubmittedFiles({
  deliveryId,
  assignmentId,
  files,
}: {
  deliveryId: string;
  assignmentId: string;
  files: StudentAssignmentSubmission['files'];
}) {
  const [failure, setFailure] = useState<ActionFailure | null>(null);

  const download = async (fileId: string) => {
    setFailure(null);
    try {
      await openInNewTab(
        async () =>
          (await fetchStudentSubmissionFileDownload(deliveryId, assignmentId, fileId)).url,
      );
    } catch (error) {
      setFailure({ error, overrides: { NOT_FOUND: 'This submitted file could not be found.' } });
    }
  };

  return (
    <>
      <ul className="mt-2 grid justify-items-start gap-2">
        {files.map((file) => (
          <li key={file.id} className="max-w-full">
            <Button
              variant="secondary"
              className="h-auto min-h-11 max-w-full py-2 wrap-anywhere whitespace-normal"
              onClick={() => void download(file.id)}
            >
              <Download aria-hidden="true" />
              Download {file.filename}
            </Button>
          </li>
        ))}
      </ul>
      {failure && <ActionError failure={failure} className="mt-2" />}
    </>
  );
}
