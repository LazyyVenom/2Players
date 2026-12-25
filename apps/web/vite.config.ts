import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const proxy = { '/ws': { target: 'ws://localhost:8787', ws: true }, '/players': 'http://localhost:8787' }

export default defineConfig({
  plugins: [react()],
  server: { proxy },
  preview: { proxy },
})
