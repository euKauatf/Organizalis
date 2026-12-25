import { defineConfig } from "vite";
import tailwindcss from "@tailwindcss/vite";
import react, { reactCompilerPreset } from "@vitejs/plugin-react";
import babel from "@rolldown/plugin-babel";

export default defineConfig(({ mode }) => ({
  plugins: [
    react(),
    tailwindcss(),
    babel({ presets: [reactCompilerPreset()] }),
  ],
  // No site ficaria uma versão nova a cada publicação, mesmo sem mudança nenhuma.
  define: {
    "import.meta.env.VITE_MONTADO_EM": JSON.stringify(mode === "site" ? "" : new Date().toISOString()),
  },
}));
