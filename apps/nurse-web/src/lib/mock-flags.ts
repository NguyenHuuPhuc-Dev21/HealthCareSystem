export const USE_MOCK_AUTH = import.meta.env.VITE_USE_MOCK_AUTH === 'true';
export const USE_MOCK_ONBOARDING = import.meta.env.VITE_USE_MOCK_ONBOARDING === 'true';
export const USE_MOCK_CREDENTIALS = import.meta.env.VITE_MOCK_CREDENTIALS === 'true';

export const USE_MOCK_AVAILABILITY = import.meta.env.VITE_USE_MOCK_AVAILABILITY === 'true';
export const USE_MOCK_JOB_BOARD = import.meta.env.VITE_USE_MOCK_JOB_BOARD === 'true';
export const USE_MOCK_SHIFTS = import.meta.env.VITE_USE_MOCK_SHIFTS === 'true';
export const USE_MOCK_WALLET = import.meta.env.VITE_USE_MOCK_WALLET === 'true';
export const USE_MOCK_TRUST_SCORE = import.meta.env.VITE_USE_MOCK_TRUST_SCORE === 'true';
export const USE_MOCK_REVIEWS = import.meta.env.VITE_USE_MOCK_REVIEWS === 'true';
export const USE_MOCK_DISPUTES = import.meta.env.VITE_USE_MOCK_DISPUTES === 'true';
export const USE_MOCK_CHAT = import.meta.env.VITE_USE_MOCK_CHAT === 'true';
export const USE_MOCK_NOTIFICATIONS = import.meta.env.VITE_USE_MOCK_NOTIFICATIONS === 'true';

export const ENABLE_PAYMENT_SIMULATOR =
  import.meta.env.DEV && import.meta.env.VITE_ENABLE_PAYMENT_SIMULATOR === 'true';
