/** Finished work that can't be changed any more: answers as text, no form. */
import type { StudentAssignmentDetail, StudentAssignmentItem } from '../../model/types';
import { AnswerMark, QuestionCard } from './QuestionCard';
import { SubmittedFiles } from './SubmittedFiles';
import { cardClass } from '@/components/ui/card-styles';
import { sectionTitleClass } from '../student-styles';

type Submission = NonNullable<StudentAssignmentDetail['submission']>;

function Answer({ item, submission }: { item: StudentAssignmentItem; submission: Submission }) {
  const answer = submission.answers.find(({ itemId }) => itemId === item.id);
  const chosen = item.options.find(({ id }) => id === answer?.selectedOptionId)?.text;
  return (
    <div className="mt-3 flex flex-wrap items-center gap-2 rounded-lg bg-gray-50 px-4 py-3 text-sm">
      <p className="min-w-0 whitespace-pre-wrap wrap-anywhere">
        {answer?.answerText ?? chosen ?? 'No answer'}
      </p>
      <AnswerMark isCorrect={answer?.isCorrect} />
    </div>
  );
}

export function SubmittedAnswers({
  deliveryId,
  detail,
  submission,
}: {
  deliveryId: string;
  detail: StudentAssignmentDetail;
  submission: Submission;
}) {
  return (
    <section aria-labelledby="submitted-answers-title" className={cardClass}>
      <h2 id="submitted-answers-title" className={sectionTitleClass}>
        Your answers
      </h2>
      <p className="mt-1 text-sm text-gray-600">Submitted. You can&apos;t change this work.</p>
      <ol className="mt-4 grid gap-4">
        {detail.items.map((item) => (
          <QuestionCard key={item.id}>
            <h3 className="text-sm font-semibold whitespace-pre-wrap wrap-break-word">
              {item.position}. {item.prompt}
            </h3>
            {item.type === 'FILE_UPLOAD' ? (
              <SubmittedFiles
                deliveryId={deliveryId}
                assignmentId={detail.id}
                files={submission.files.filter(({ itemId }) => itemId === item.id)}
              />
            ) : (
              <Answer item={item} submission={submission} />
            )}
          </QuestionCard>
        ))}
      </ol>
    </section>
  );
}
