import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { fileURLToPath } from 'node:url'
const here = (path) => fileURLToPath(new URL(path, import.meta.url))
export default defineConfig({
  root: here('.'),
  base: './',
  plugins: [vue()],
  build: {
    outDir: here('../dist-site'),
    emptyOutDir: true,
    rolldownOptions: { input: { home: here('index.html'), demo: here('demo/index.html') } },
  },
})
