// Same palette as the web app (frontend/src/index.css).
export const ink = {
  50: '#f4f5f8', 100: '#e6e8ef', 200: '#cdd1de', 300: '#a3a9bd', 400: '#737b94',
  500: '#555d75', 600: '#434a60', 700: '#363c4f', 800: '#2d3648', 900: '#1c2131',
};
export const brand = {
  50: '#f1f1fb', 100: '#e3e4f6', 200: '#c9cbee', 300: '#a6a9e1', 400: '#8487d1',
  500: '#6b6fc0', 600: '#5a5db0', 700: '#4a4c93', 800: '#3d3f77', 900: '#2f3159',
};

// Colourful accents used for stat tiles and card markers (as on the web dashboard).
export const tones = {
  violet: { bg: '#f3efff', border: '#ddd2fe', fg: '#6d28d9', solid: '#8b5cf6' },
  sky: { bg: '#eaf6fe', border: '#bae2fd', fg: '#0369a1', solid: '#0ea5e9' },
  emerald: { bg: '#e9faf2', border: '#b3edd2', fg: '#047857', solid: '#10b981' },
  amber: { bg: '#fff7e6', border: '#fde3a7', fg: '#b45309', solid: '#f59e0b' },
  pink: { bg: '#fdeef6', border: '#fbcfe8', fg: '#be185d', solid: '#ec4899' },
  red: { bg: '#fef0f0', border: '#fecaca', fg: '#b91c1c', solid: '#ef4444' },
  teal: { bg: '#e8f8f6', border: '#a7e6dd', fg: '#0f766e', solid: '#14b8a6' },
  indigo: { bg: '#eef0ff', border: '#c7cdfe', fg: '#4338ca', solid: '#6366f1' },
};

export const colors = {
  bg: ink[50],
  card: '#ffffff',
  text: ink[900],
  muted: ink[500],
  faint: ink[400],
  border: ink[100],
  primary: ink[800],
  brand: brand[600],
  danger: '#dc2626',
  success: '#059669',
  whatsapp: '#16a34a',
};

export const radius = { sm: 8, md: 12, lg: 16, xl: 20 };
