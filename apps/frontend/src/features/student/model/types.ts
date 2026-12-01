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
