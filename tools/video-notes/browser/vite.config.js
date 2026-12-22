import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

const ortFolder = fileURLToPath(new URL("node_modules/onnxruntime-web/dist/", import.meta.url));
const ortFiles = readdirSync(ortFolder).filter((name) => /^ort-wasm-simd-threaded\.asyncify\.(mjs|wasm)$/.test(name));

/** Serve the model runtime from our own site instead of a third-party CDN. */
const ownRuntime = {
  name: "own-runtime",
  configureServer(server) {
    server.middlewares.use("/ort/", (request, response, next) => {
      const name = request.url.split("?")[0].slice(1);
      if (!ortFiles.includes(name)) return next();
      response.setHeader("Content-Type", name.endsWith(".wasm") ? "application/wasm" : "text/javascript");
      response.end(readFileSync(ortFolder + name));
    });
  },
  generateBundle() {
    for (const name of ortFiles) {
      this.emitFile({ type: "asset", fileName: `ort/${name}`, source: readFileSync(ortFolder + name) });
    }
  },
};

export default defineConfig({
  // The speech and text readers must share one copy of the runtime.
  resolve: { alias: [{ find: /^onnxruntime-web$/, replacement: "onnxruntime-web/webgpu" }] },
  plugins: [ownRuntime],
  worker: { format: "es" },
  build: { target: "es2022", chunkSizeWarningLimit: 4000 },
});
