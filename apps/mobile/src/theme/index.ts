// Design tokens. Use these instead of raw numbers and hex values.
export const colors = {
  primary: '#0F766E',
  primaryText: '#FFFFFF',
  danger: '#B91C1C',
  warning: '#B45309',
  success: '#15803D',
  info: '#1D4ED8',
  text: '#111827',
  muted: '#6B7280',
  bg: '#F9FAFB',
  card: '#FFFFFF',
  border: '#E5E7EB',
} as const;

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;
export const radius = 12;
export const fontSize = { sm: 14, md: 16, lg: 18, xl: 22, xxl: 28, huge: 36 } as const;
export const minTouch = 56;
