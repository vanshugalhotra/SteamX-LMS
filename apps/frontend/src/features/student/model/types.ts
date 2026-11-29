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
