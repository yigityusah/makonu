import { defineConfig, minimal2023Preset as preset } from '@vite-pwa/assets-generator/config';

// Siyah zeminli ikonlar (maskable ve Apple ikonlarında da kenar boşluğu siyah olsun)
export default defineConfig({
  preset: {
    ...preset,
    transparent: { ...preset.transparent, padding: 0 },
    maskable: { ...preset.maskable, padding: 0.12, resizeOptions: { background: '#000000' } },
    apple: { ...preset.apple, padding: 0.12, resizeOptions: { background: '#000000' } },
  },
  images: ['public/logo.svg'],
});
