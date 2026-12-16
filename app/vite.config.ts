import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  base: process.env.NODE_ENV === 'production' ? '/education-next/' : '/',
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [{ name: 'editor-vendor', test: /node_modules[\\/](@tiptap|@prosemirror|prosemirror-)[\\/]/ }],
        },
      },
    },
  },
})
