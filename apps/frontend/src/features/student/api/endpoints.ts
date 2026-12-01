export const LEARNING_ENDPOINTS = {
  courses: '/learning/courses',
  deliveryOutline: (deliveryId: string) => `/learning/deliveries/${deliveryId}/outline`,
  deliveryProgress: (deliveryId: string) => `/learning/deliveries/${deliveryId}/progress`,
} as const;
