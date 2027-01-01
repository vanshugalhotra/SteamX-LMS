export interface AssetAccess {
  url: string;
  expiresAt: string;
  type: string;
  mimeType: string;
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
