import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export default defineConfig(({ mode }) => {
  const api = loadEnv(mode, __dirname).VITE_API_URL || "http://localhost:8000";
  const origin = api.startsWith("/") ? "'self'" : new URL(api).origin;
  const policy =
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data: blob: https:; object-src 'none'; base-uri 'none'; connect-src 'self' " +
    origin;
  const headers = {
    "X-Frame-Options": "DENY",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "strict-origin-when-cross-origin",
  };
  return {
    preview: {
      headers: {
        ...headers,
        "Content-Security-Policy": policy + "; frame-ancestors 'none'",
      },
    },
    plugins: [
      react(),
      tailwindcss(),
      {
        name: "convene-security",
        apply: "build",
        transformIndexHtml: {
          order: "pre",
          handler: () => [
            {
              tag: "meta",
              attrs: {
                "http-equiv": "Content-Security-Policy",
                content: policy,
              },
              injectTo: "head-prepend",
            },
          ],
        },
        generateBundle() {
          this.emitFile({
            type: "asset",
            fileName: "_headers",
            source:
              "/*\n" +
              Object.entries({
                ...headers,
                "Content-Security-Policy": policy + "; frame-ancestors 'none'",
              })
                .map(([name, value]) => "  " + name + ": " + value)
                .join("\n") +
              "\n",
          });
        },
      },
    ],
    server: {
      headers,
      port: 5173,
      strictPort: true,
    },
    resolve: {
      alias: {
        "@": path.resolve(__dirname, "./src"),
      },
    },
  };
});
