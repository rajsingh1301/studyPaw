import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { defineConfig } from 'electron-vite'
import react from '@vitejs/plugin-react'

const shared = { '@shared': resolve('src/shared') }
const version = (JSON.parse(readFileSync('package.json', 'utf8')) as { version: string }).version

export default defineConfig({
  main: {
    resolve: { alias: shared },
    build: {
      // get-windows ships a native binary; keep it out of the bundle
      externalizeDeps: true
    }
  },
  preload: {
    resolve: { alias: shared },
    build: {
      // Sandboxed preloads must be CommonJS (the package is "type": "module", hence .cjs).
      rollupOptions: { output: { format: 'cjs', entryFileNames: '[name].cjs' } }
    }
  },
  renderer: {
    // Three windows: the main app (src/renderer), the pet overlay (src/overlay) and the break quiz popup (src/quiz)
    root: 'src',
    resolve: { alias: shared },
    plugins: [react()],
    define: { __APP_VERSION__: JSON.stringify(version) },
    build: {
      rollupOptions: {
        input: {
          renderer: resolve('src/renderer/index.html'),
          overlay: resolve('src/overlay/index.html'),
          quiz: resolve('src/quiz/index.html')
        }
      }
    }
  }
})
