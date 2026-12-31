/** Finished work that can't be changed any more: answers as text, no form. */
import type { StudentAssignmentDetail, StudentAssignmentItem } from '../../model/types';
import {
  AnswerMark,
  promptClass,
  QuestionCard,
  questionListClass,
  QuestionNumber,
} from './QuestionCard';
import { SubmittedFiles } from './SubmittedFiles';
import { sectionTitleClass } from '../student-styles';

type Submission = NonNullable<StudentAssignmentDetail['submission']>;

function Answer({ item, submission }: { item: StudentAssignmentItem; submission: Submission }) {
  const answer = submission.answers.find(({ itemId }) => itemId === item.id);
  const chosen = item.options.find(({ id }) => id === answer?.selectedOptionId)?.text;
  return (
    <div className="mt-3 flex flex-wrap items-center gap-2 rounded-lg bg-neutral-100 px-4 py-3 text-base">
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
    <section
      aria-labelledby="submitted-answers-title"
      className="rounded-lg border border-border bg-white"
    >
      <div className="border-b border-border px-4 py-3 sm:px-6">
        <h2 id="submitted-answers-title" className={sectionTitleClass}>
          Your answers
        </h2>
        <p className="text-sm text-neutral-600">Submitted. You can&apos;t change this work.</p>
      </div>
      <ol className={questionListClass}>
        {detail.items.map((item) => (
          <QuestionCard key={item.id} position={item.position} answered>
            <h3 className={promptClass}>
              <QuestionNumber position={item.position} />
              {item.prompt}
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
