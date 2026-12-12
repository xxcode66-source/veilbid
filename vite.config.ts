import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

// COOP/COEP enable cross-origin isolation -> multi-threaded WASM in the
// Zama SDK encrypt worker (docs: web() transport). Not strictly required,
// but it noticeably speeds up FHE encryption.
const isolationHeaders = {
  "Cross-Origin-Opener-Policy": "same-origin",
  "Cross-Origin-Embedder-Policy": "credentialless",
};

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: { headers: isolationHeaders, port: 5173 },
  preview: { headers: isolationHeaders, port: 4173 },
  optimizeDeps: {
    // The Zama SDK ships its own worker + WASM; pre-bundling breaks the
    // worker URL rewriting, so keep it out of esbuild pre-bundling.
    exclude: ["@zama-fhe/sdk"],
  },
  build: { target: "es2022", chunkSizeWarningLimit: 1600 },
});
