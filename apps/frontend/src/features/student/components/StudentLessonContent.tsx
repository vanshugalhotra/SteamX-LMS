import { LessonContentView } from '@/components/lesson-content/LessonContentView';
import type { StudentLearningLessonContent } from '../model/types';
import { useStudentLessonAssetAccess } from '../queries';

export function StudentLessonContent({
  deliveryId,
  lessonId,
  content,
}: {
  deliveryId: string;
  lessonId: string;
  content: StudentLearningLessonContent;
}) {
  const useAssetUrl = (assetId: string) =>
    useStudentLessonAssetAccess(deliveryId, lessonId, assetId);
  const assets = Object.fromEntries(content.assets.map((asset) => [asset.id, asset]));

  return (
    <LessonContentView
      blocks={content.blocks}
      assets={assets}
      useAssetUrl={useAssetUrl}
      lessonReference={{ deliveryId, lessonId }}
    />
  );
}
