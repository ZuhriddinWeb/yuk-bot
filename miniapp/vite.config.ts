import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    host: true,
    // ngrok/cloudflared tunnel orqali ochilganda ham ishlashi uchun
    allowedHosts: true,
    proxy: { '/api': 'http://localhost:3000' },
  },
});
