export interface DeliveryTeacher {
  id: string;
  teacherId: string;
  name: string;
  steamxId: string;
  /** An inactive teacher stays assigned but can't sign in. */
  accountStatus: 'ACTIVE' | 'INACTIVE';
  assignedAt: string;
  assignedBy: { id: string; name: string } | null;
  removedAt: string | null;
  removedBy: { id: string; name: string } | null;
}

export interface DeliveryTeacherListParams {
  deliveryId: string;
  page: number;
  limit: number;
}

export interface CreateDeliveryPayload {
  schoolId: string;
  courseId: string;
  academicYear: string;
  label: string;
}

export interface UpdateDeliveryLabelPayload {
  label: string;
}
