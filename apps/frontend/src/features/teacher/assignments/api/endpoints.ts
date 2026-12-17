export const DELIVERY_ASSIGNMENT_ENDPOINTS = {
  list: (deliveryId: string) => `/deliveries/${deliveryId}/assignments`,
  detail: (deliveryId: string, assignmentId: string) =>
    `/deliveries/${deliveryId}/assignments/${assignmentId}`,
  fromTemplate: (deliveryId: string) => `/deliveries/${deliveryId}/assignments/from-template`,
  publish: (deliveryId: string, assignmentId: string) =>
    `/deliveries/${deliveryId}/assignments/${assignmentId}/publish`,
  unpublish: (deliveryId: string, assignmentId: string) =>
    `/deliveries/${deliveryId}/assignments/${assignmentId}/unpublish`,
};

export const TEACHER_SUBMISSION_ENDPOINTS = {
  list: (deliveryId: string, assignmentId: string) =>
    `/deliveries/${deliveryId}/assignments/${assignmentId}/submissions`,
  detail: (deliveryId: string, assignmentId: string, submissionId: string) =>
    `/deliveries/${deliveryId}/assignments/${assignmentId}/submissions/${submissionId}`,
  fileDownload: (deliveryId: string, assignmentId: string, submissionId: string, fileId: string) =>
    `/deliveries/${deliveryId}/assignments/${assignmentId}/submissions/${submissionId}/files/${fileId}/download`,
};
