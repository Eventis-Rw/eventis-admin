import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

const require = createRequire(import.meta.url);

// When Windows Smart App Control blocks @tailwindcss/oxide-win32-x64-msvc,
// @tailwindcss/oxide falls back to @tailwindcss/oxide-wasm32-wasi whose WASI
// preopen uses a Windows drive root ("C:\") that Rust's POSIX WASI filesystem
// cannot walk, producing 0 scanned files and an empty @layer utilities block.
// Bridge file discovery via Node's fs and delegate candidate extraction to the
// WASM Scanner.scanFiles() API. No-op on non-Windows or native bindings.
if (process.platform === "win32") {
  try {
    const oxide = require("@tailwindcss/oxide");
    const usingWasi = Object.keys(require.cache).some((key) =>
      key.endsWith("tailwindcss-oxide.wasi.cjs"),
    );

    if (usingWasi && oxide.Scanner && !oxide.Scanner.__win32WasiPatched) {
      const OriginalScanner = oxide.Scanner;
      const SKIP_DIRS = new Set([
        ".git",
        ".next",
        ".turbo",
        ".vercel",
        "coverage",
        "dist",
        "node_modules",
        "out",
      ]);
      const SCAN_EXTS = new Set([
        "cjs",
        "html",
        "js",
        "jsx",
        "md",
        "mdx",
        "mjs",
        "ts",
        "tsx",
      ]);

      class Win32WasiScanner {
        static __win32WasiPatched = true;

        constructor(opts = {}) {
          this._sources = Array.isArray(opts.sources) ? opts.sources : [];
          this._inner = new OriginalScanner({});
          this._mtimes = new Map();
          this._candidates = null;
          this._files = [];
          this._globs = [];
        }

        _collectFiles() {
          const found = new Set();
          const globs = [];
          const seenGlobDirs = new Set();

          const walk = (dir) => {
            let entries;
            try {
              entries = fs.readdirSync(dir, { withFileTypes: true });
            } catch {
              return;
            }
            for (const entry of entries) {
              const full = path.join(dir, entry.name);
              if (entry.isDirectory()) {
                if (!SKIP_DIRS.has(entry.name)) walk(full);
              } else if (entry.isFile()) {
                const ext = path.extname(entry.name).slice(1).toLowerCase();
                if (SCAN_EXTS.has(ext)) found.add(full);
              }
            }
          };

          for (const source of this._sources) {
            if (!source || source.negated || !source.base) continue;
            const base = path.resolve(source.base);
            let stat;
            try {
              stat = fs.statSync(base);
            } catch {
              continue;
            }

            if (stat.isFile()) {
              found.add(base);
              continue;
            }

            let topEntries;
            try {
              topEntries = fs.readdirSync(base, { withFileTypes: true });
            } catch {
              continue;
            }

            for (const entry of topEntries) {
              const full = path.join(base, entry.name);
              if (entry.isDirectory()) {
                if (SKIP_DIRS.has(entry.name)) continue;
                if (!seenGlobDirs.has(full)) {
                  seenGlobDirs.add(full);
                  globs.push({
                    base: full,
                    pattern: "**/*.{tsx,ts,jsx,js,mjs,cjs,mdx,md,html}",
                  });
                }
                walk(full);
              } else if (entry.isFile()) {
                const ext = path.extname(entry.name).slice(1).toLowerCase();
                if (SCAN_EXTS.has(ext)) found.add(full);
              }
            }
          }

          this._files = Array.from(found);
          this._globs = globs;
          return this._files;
        }

        scan() {
          const currentFiles = this._collectFiles();
          const currentSet = new Set(currentFiles);

          let deleted = false;
          for (const cachedFile of this._mtimes.keys()) {
            if (!currentSet.has(cachedFile)) {
              this._mtimes.delete(cachedFile);
              deleted = true;
            }
          }

          const changed = [];
          const nextMtimes = new Map();
          for (const file of currentFiles) {
            let stat;
            try {
              stat = fs.statSync(file);
            } catch {
              continue;
            }
            nextMtimes.set(file, stat.mtimeMs);
            if (this._mtimes.get(file) !== stat.mtimeMs) {
              changed.push(file);
            }
          }

          if (this._candidates && !deleted && changed.length === 0) {
            return this._candidates;
          }

          const needsFullScan =
            !this._candidates || deleted || changed.length > 10;
          const filesToScan = needsFullScan ? currentFiles : changed;

          const inputs = [];
          for (const file of filesToScan) {
            try {
              const content = fs.readFileSync(file, "utf8");
              const extension =
                path.extname(file).slice(1).toLowerCase() || "tsx";
              inputs.push({ content, extension });
            } catch {
              // Ignore transiently unreadable files during editor writes.
            }
          }

          const extracted =
            inputs.length > 0 ? this._inner.scanFiles(inputs) : [];
          if (needsFullScan) {
            this._candidates = extracted;
          } else {
            const merged = new Set(this._candidates);
            for (const candidate of extracted) merged.add(candidate);
            this._candidates = Array.from(merged);
          }

          this._mtimes = nextMtimes;
          return this._candidates;
        }

        scanFiles(input) {
          return this._inner.scanFiles(input);
        }

        getCandidatesWithPositions(input) {
          return this._inner.getCandidatesWithPositions(input);
        }

        get files() {
          return this._files;
        }

        get scannedFiles() {
          return this._files;
        }

        get globs() {
          return this._globs;
        }

        get normalizedSources() {
          return this._globs;
        }
      }

      oxide.Scanner = Win32WasiScanner;
    }
  } catch {
    // Let @tailwindcss/postcss surface any loading error normally.
  }
}

const config = {
  plugins: {
    "@tailwindcss/postcss": {},
  },
};

export default config;
