export const DELIVERY_ENDPOINTS = {
  list: '/deliveries',
  byId: (id: string) => `/deliveries/${id}`,
  status: (id: string) => `/deliveries/${id}/status`,
  teachers: (id: string) => `/deliveries/${id}/teachers`,
  teacher: (id: string, teacherId: string) => `/deliveries/${id}/teachers/${teacherId}`,
  enrollments: (id: string) => `/deliveries/${id}/enrollments`,
  enrollment: (id: string, studentId: string) => `/deliveries/${id}/enrollments/${studentId}`,
  enrollableStudents: (id: string) => `/deliveries/${id}/enrollable-students`,
  studentProgressList: (id: string) => `/deliveries/${id}/progress/students`,
  studentProgress: (id: string, studentId: string) =>
    `/deliveries/${id}/progress/students/${studentId}`,
  grades: (id: string) => `/deliveries/${id}/grades`,
  releases: (id: string) => `/deliveries/${id}/releases`,
  releaseLesson: (id: string, lessonId: string) => `/deliveries/${id}/releases/lessons/${lessonId}`,
  releaseModule: (id: string, moduleId: string) => `/deliveries/${id}/releases/modules/${moduleId}`,
  taughtLesson: (id: string, lessonId: string) => `/deliveries/${id}/teachings/lessons/${lessonId}`,
} as const;
