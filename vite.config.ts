// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - TanStack devtools (dev-only, first), tanstackStart, viteReact, tailwindcss, tsConfigPaths,
//     nitro (build-only using cloudflare as a default target), VITE_* env injection, @ path alias,
//     React/TanStack dedupe, error logger plugins, and sandbox detection (port/host/strictPort).
// Never set ssr.external or resolve.external: the Worker has no runtime module resolution, so
// the build fails. Never add compression (compressPublicAssets, vite-plugin-compression):
// hosting already compresses at the edge.
// You can pass additional config via defineConfig({ vite: { ... }, etc... }) if needed.
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { defineConfig } from "@lovable.dev/vite-tanstack-config";
import { loadEnv } from "vite";

const SKIP_DIRS = new Set(["node_modules", ".git", ".output", "dist", ".nitro", ".tanstack"]);
const SCAN_EXTS = new Set([".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs", ".html", ".md", ".mdx"]);

interface OxideSource {
  base: string;
  pattern: string;
  negated?: boolean;
}

interface OxideScannerInstance {
  scan(): string[];
  scanFiles(input: Array<{ content: string; extension: string }>): string[];
  readonly files: string[];
}

type OxideScannerCtor = new (opts?: { sources?: OxideSource[] }) => OxideScannerInstance;

function collectSourceFiles(sources: OxideSource[]): string[] {
  const out = new Set<string>();
  for (const src of sources) {
    if (src.negated) continue;
    const staticParts: string[] = [];
    for (const seg of (src.pattern || "").split("/")) {
      if (/[*?{[\]!]/.test(seg)) break;
      if (seg) staticParts.push(seg);
    }
    const rootDir = path.resolve(src.base, ...staticParts);
    if (!fs.existsSync(rootDir)) continue;
    const walk = (dir: string) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        if (entry.name.startsWith(".") || SKIP_DIRS.has(entry.name)) continue;
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (entry.isFile() && SCAN_EXTS.has(path.extname(entry.name))) out.add(full);
      }
    };
    const stat = fs.statSync(rootDir);
    if (stat.isDirectory()) walk(rootDir);
    else if (stat.isFile()) out.add(rootDir);
  }
  return [...out];
}

// Windows Application Control can block unsigned native `.node` addons, causing `@tailwindcss/oxide`
// to fall back to `@tailwindcss/oxide-wasm32-wasi`, whose filesystem walker returns 0 files on
// Windows drive paths. When that happens, feed source contents via `scanFiles` instead.
function installWindowsWasiScannerFallback() {
  if (process.platform !== "win32") return;
  try {
    const req = createRequire(import.meta.url);
    const twViteDir = path.dirname(req.resolve("@tailwindcss/vite"));
    const twNodeDir = path.dirname(req.resolve("@tailwindcss/node", { paths: [twViteDir] }));
    const oxidePath = req.resolve("@tailwindcss/oxide", { paths: [twNodeDir] });
    const oxide = req(oxidePath) as { Scanner: OxideScannerCtor };
    const OriginalScanner = oxide.Scanner;

    const srcDir = path.resolve("src");
    if (!fs.existsSync(srcDir)) return;
    const probe = new OriginalScanner({
      sources: [{ base: srcDir, pattern: "**/*", negated: false }],
    });
    if (probe.scan().length > 0) return;

    class FallbackScanner extends OriginalScanner {
      #sources: OxideSource[];
      #fallbackFiles: string[] = [];

      constructor(opts?: { sources?: OxideSource[] }) {
        super(opts);
        this.#sources = opts?.sources ?? [];
      }

      override scan(): string[] {
        const res = super.scan();
        if (res.length > 0 || this.#sources.length === 0) return res;
        const files = collectSourceFiles(this.#sources);
        this.#fallbackFiles = files;
        if (files.length === 0) return res;
        return this.scanFiles(
          files.map((file) => ({
            content: fs.readFileSync(file, "utf8"),
            extension: path.extname(file).slice(1),
          })),
        );
      }

      override get files(): string[] {
        const nativeFiles = super.files;
        return nativeFiles.length > 0 ? nativeFiles : this.#fallbackFiles;
      }
    }

    oxide.Scanner = FallbackScanner;
  } catch {
    // Leave default Tailwind scanner untouched if resolution fails.
  }
}

installWindowsWasiScannerFallback();

export default defineConfig(({ mode }) => {
  // Load server-only local credentials from .env without adding them to the
  // browser's import.meta.env bundle.
  const env = loadEnv(mode, process.cwd(), "");
  for (const key of [
    "ADMIN_EMAIL",
    "ADMIN_PASSWORD",
    "SMTP_USER",
    "SMTP_APP_PASSWORD",
    "ADMIN_OTP_SECRET",
  ]) {
    if (!process.env[key] && env[key]) process.env[key] = env[key];
  }

  return {
    tanstackStart: {
      // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
      server: { entry: "server" },
    },
  };
});
