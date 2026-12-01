export interface StudentLearningCourse {
  deliveryId: string;
  course: {
    id: string;
    title: string;
    description: string | null;
  };
  label: string;
  academicYear: string;
  totalLessons: number;
  completedLessons: number;
  subscriptionActive: boolean;
}

export interface StudentLearningLesson {
  id: string;
  title: string;
  position: number;
  completed: boolean;
}

export interface StudentLearningModule {
  id: string;
  title: string;
  position: number;
  lessons: StudentLearningLesson[];
}

export interface StudentLearningOutline {
  deliveryId: string;
  course: {
    id: string;
    title: string;
  };
  modules: StudentLearningModule[];
}

export interface StudentLearningProgress {
  deliveryId: string;
  totalLessons: number;
  completedLessons: number;
  modules: {
    moduleId: string;
    title: string;
    position: number;
    totalLessons: number;
    completedLessons: number;
  }[];
  assignments: {
    total: number;
    pending: number;
    submitted: number;
    graded: number;
  };
}

export interface StudentLearningLessonContentBlock {
  id: string;
  type: string;
  assetId?: string;
  content: Record<string, unknown>;
  columns?: [StudentLearningLessonContentBlock | null, StudentLearningLessonContentBlock | null];
}

export interface StudentLearningLessonAsset {
  id: string;
  type: string;
  title: string;
  mimeType: string | null;
}

export interface StudentLearningLessonContent {
  lessonId: string;
  title: string;
  blocks: StudentLearningLessonContentBlock[];
  assets: StudentLearningLessonAsset[];
}

export interface StudentLearningLessonAssetAccess {
  url: string;
  expiresAt: string;
  type: string;
  mimeType: string;
  viewer: {
    name: string;
    steamxId: string;
    schoolName: string;
    issuedAt: string;
  };
}

export interface StudentLearningLessonCompletion {
  lessonId: string;
  completed: boolean;
  completedAt: string;
}
