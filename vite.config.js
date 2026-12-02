import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          includeDependenciesRecursively: false,
          groups: [
            {
              name: 'firebase-firestore',
              test: /node_modules\/(?:(?:@firebase|firebase)\/firestore|@firebase\/webchannel-wrapper|re2js)\//,
            },
            {
              name: 'firebase-core',
              test: /node_modules\/(?:(?:@firebase|firebase)\/(?:app|app-check|auth|component|database|logger|util)|idb|tslib)\//,
            },
          ],
        },
      },
    },
  },
})
