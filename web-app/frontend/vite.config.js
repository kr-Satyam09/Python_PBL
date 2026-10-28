import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
// Dev only: forwards /api to FastAPI so the browser sees one origin (cookies just work). No secrets here.
export default defineConfig({ plugins: [react()], server: { proxy: { "/api": "http://localhost:8000" } } });
