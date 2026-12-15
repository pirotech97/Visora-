import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss()
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
      dedupe: ['react', 'react-dom', 'react/jsx-runtime', 'react/jsx-dev-runtime'],
    },
    optimizeDeps: {
      noDiscovery: true,
      entries: ['index.html', 'src/**/*.{ts,tsx}'],
      holdUntilCrawlEnd: true,
      include: [
        'react',
        'react/jsx-runtime',
        'react/jsx-dev-runtime',
        'react-dom',
        'react-dom/client',
        '@supabase/supabase-js',
        'lucide-react',
        '@breezystack/lamejs',
        'docx',
        'html-to-pdfmake',
        'html2canvas',
        'jspdf',
        'jszip',
        'mammoth',
        'pdf-lib',
        'pdfjs-dist',
        'pdfmake/build/pdfmake',
        'pdfmake/build/vfs_fonts',
      ],
      exclude: ['@ffmpeg/ffmpeg', '@ffmpeg/util'],
    },
    build: {
      outDir: 'dist',
    },
    server: {
      hmr: process.env.DISABLE_HMR !== 'true',
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
