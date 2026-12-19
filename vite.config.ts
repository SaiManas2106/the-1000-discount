import { readFileSync } from 'node:fs'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'

// Keep the third-party notices with the file, even when it travels on its own.
const bundledPackages = [
  'react', 'react-dom', 'scheduler', 'lucide-react',
  '@fontsource-variable/dm-sans', '@fontsource-variable/jetbrains-mono',
]

export default defineConfig({
  base: './',
  build: { modulePreload: false },
  plugins: [
    react(),
    viteSingleFile(),
    {
      name: 'include-license-notices',
      apply: 'build',
      transformIndexHtml() {
        const notices = bundledPackages.map(name =>
          name + '\n' + readFileSync(`node_modules/${name}/LICENSE`, 'utf8'),
        )
        // Keep the charset declaration within the first 1,024 bytes for offline use.
        return [{
          tag: 'script',
          injectTo: 'body',
          attrs: { type: 'text/plain', id: 'licenses' },
          children: notices.join('\n'),
        }]
      },
    },
  ],
})
