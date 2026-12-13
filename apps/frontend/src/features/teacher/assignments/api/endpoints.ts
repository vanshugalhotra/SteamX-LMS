export const DELIVERY_ASSIGNMENT_ENDPOINTS = {
  list: (deliveryId: string) => `/deliveries/${deliveryId}/assignments`,
  detail: (deliveryId: string, assignmentId: string) =>
    `/deliveries/${deliveryId}/assignments/${assignmentId}`,
};
