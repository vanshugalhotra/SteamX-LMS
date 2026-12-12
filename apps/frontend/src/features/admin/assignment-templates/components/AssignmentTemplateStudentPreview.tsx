import { Eye, Upload } from 'lucide-react';
import type { AssignmentRubricCategory } from '../model/types';

export type StudentPreviewItem =
  | { type: 'SINGLE_CHOICE'; prompt: string; options: { text: string }[] }
  | { type: 'TEXT'; prompt: string; config?: { maxLength: number } }
  | {
      type: 'FILE_UPLOAD';
      prompt: string;
      config: {
        maxFiles: number;
        maxSizeMb: number;
        allowedTypes: ('PDF' | 'IMAGE' | 'PRESENTATION')[];
      };
    };

interface Props {
  title: string;
  description: string;
  items: StudentPreviewItem[];
  rubric: AssignmentRubricCategory[] | null;
  courseName?: string;
}

export function AssignmentTemplateStudentPreview({
  title,
  description,
  items,
  rubric,
  courseName,
}: Props) {
  return (
    <article
      aria-label="Student preview"
      className="mx-auto grid w-full max-w-190 gap-4.5 rounded-3xl border border-gray-200 bg-white p-5 sm:p-7"
    >
      <div className="flex items-start gap-2.5 rounded-[14px] bg-[#D9F2EE] px-3.5 py-3 text-[13px] leading-normal text-[#0E5B51]">
        <Eye className="mt-0.5 size-4.5 shrink-0" aria-hidden="true" />
        <span>
          <b>Read-only student preview.</b> This is how students would see a copy of this template.
          Correct answers are never shown here.
        </span>
      </div>
      <header>
        <p className="m-0 text-[13px] font-semibold text-gray-500">
          {courseName?.trim() ? courseName : 'No course selected'}
        </p>
        <h2 className="mt-1 text-2xl font-bold text-brand-navy">{title || 'Untitled template'}</h2>
        {description && (
          <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-gray-600">
            {description}
          </p>
        )}
      </header>
      {items.length ? (
        <ol className="m-0 grid list-none gap-4 p-0">
          {items.map((item, index) => (
            <li
              key={index}
              className="grid min-w-0 gap-2.5 rounded-2xl border-[1.5px] border-gray-200 p-4.5"
            >
              <h3 className="m-0 text-[15px] font-semibold leading-[1.45] text-brand-navy">
                {String(index + 1)}. {item.prompt || 'Question not written yet'}
              </h3>
              {item.type === 'SINGLE_CHOICE' && (
                <div className="grid gap-2.5">
                  {item.options.map((option, optionIndex) => (
                    <div
                      key={optionIndex}
                      className="flex items-center gap-2.5 rounded-xl border-[1.5px] border-gray-200 bg-brand-tint px-3.5 py-2.5 text-sm"
                    >
                      <span
                        className="size-4 rounded-full border border-gray-400"
                        aria-hidden="true"
                      />
                      {option.text || `Option ${String(optionIndex + 1)}`}
                    </div>
                  ))}
                </div>
              )}
              {item.type === 'TEXT' && (
                <div className="min-h-22.5 rounded-xl border-[1.5px] border-gray-200 bg-brand-tint px-3 py-2.5 text-sm text-gray-500">
                  {item.config?.maxLength === 500
                    ? 'Short answer'
                    : 'Students type their answer here'}
                </div>
              )}
              {item.type === 'FILE_UPLOAD' && (
                <div className="grid place-items-center rounded-[14px] border-[1.5px] border-dashed border-gray-300 bg-brand-tint px-4 py-5 text-center text-[13.5px] text-gray-500">
                  <Upload className="mb-2 size-5 text-brand-navy" aria-hidden="true" />
                  <span>
                    {item.config.allowedTypes.includes('PDF') &&
                    item.config.allowedTypes.length === 1
                      ? 'PDF only'
                      : item.config.allowedTypes.every((type) => type === 'IMAGE')
                        ? 'Images only'
                        : 'Any file type'}
                    . Students choose a file to upload here.
                  </span>
                </div>
              )}
            </li>
          ))}
        </ol>
      ) : (
        <p className="text-sm text-gray-500">Items you add will appear here.</p>
      )}
      {rubric && (
        <section className="grid gap-0 rounded-2xl border-[1.5px] border-gray-200 p-4.5">
          <h3 className="mb-2 text-[15px] font-bold text-brand-navy">
            How your work will be reviewed
          </h3>
          <div className="grid">
            {rubric.map((category, index) => (
              <div
                key={index}
                className={`py-2.5 ${index < rubric.length - 1 ? 'border-b border-gray-200' : ''}`}
              >
                <h4 className="font-bold text-brand-navy">
                  {category.name || `Category ${String(index + 1)}`}
                </h4>
                {category.description && (
                  <p className="mt-0.5 text-sm leading-relaxed text-gray-500">
                    {category.description}
                  </p>
                )}
              </div>
            ))}
          </div>
        </section>
      )}
    </article>
  );
}
