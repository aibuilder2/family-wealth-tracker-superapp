import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Family Wealth SuperApp — Parivar Finance & Vault',
    short_name: 'Family Wealth SuperApp',
    description: 'Parivar Finance, Milk & Staff Hisab, Hospital Bills & Reports, Stock Radar & Vault',
    start_url: '/home',
    display: 'standalone',
    background_color: '#0B1B28',
    theme_color: '#0B1B28',
    orientation: 'portrait',
    icons: [
      {
        src: '/icon',
        sizes: '32x32',
        type: 'image/png',
      },
      {
        src: '/favicon.ico',
        sizes: 'any',
        type: 'image/x-icon',
      },
    ],
  };
}
