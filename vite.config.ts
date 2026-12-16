import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parseEnv } from "node:util";
import { defineConfig, type Plugin } from "vite-plus";

const manifestPath = fileURLToPath(new URL("./build/cloudflare.bar.xml", import.meta.url));

function barArtifact(): Plugin {
  return {
    name: "bar-artifact",
    buildStart() {
      this.addWatchFile(manifestPath);
    },
    generateBundle(_options, bundle) {
      const chunks = Object.values(bundle).filter((item) => item.type === "chunk");
      const entry = chunks[0];
      if (chunks.length !== 1 || !entry?.isEntry || entry.imports.length > 0) {
        this.error("Build the dashboard as one self-contained Worker.");
      }
      const worker = entry.code.replaceAll("]]>", "]]]]><![CDATA[>");
      const source = readFileSync(manifestPath, "utf8").replace("__WORKER__", () => worker);
      delete bundle[entry.fileName];
      this.emitFile({ type: "asset", fileName: "cloudflare.bar", source });
      const id = existsSync(".env.local")
        ? parseEnv(readFileSync(".env.local", "utf8")).CLOUDFLARE_CLIENT_ID
        : undefined;
      if (id) {
        if (!/^[a-zA-Z0-9_-]{8,128}$/.test(id)) this.error("Invalid OAuth client ID.");
        this.emitFile({
          type: "asset",
          fileName: "cloudflare-private.bar",
          source: source.replace('name="clientId"', `name="clientId" default="${id}"`),
        });
      }
    },
  };
}

export default defineConfig({
  plugins: [barArtifact()],
  build: { target: "es2022", minify: false, lib: { entry: "src/index.ts", formats: ["es"] } },
  test: { restoreMocks: true },
  fmt: {
    sortImports: { newlinesBetween: false },
    sortTailwindcss: {},
    ignorePatterns: ["dist/**", "AGENTS.md", "LICENSE"],
  },
  lint: {
    plugins: ["unicorn", "typescript", "oxc", "react", "promise", "import", "jsx-a11y", "vitest"],
    categories: { correctness: "error" },
    rules: { "import/no-cycle": "error", "typescript/return-await": "error" },
    options: {
      typeAware: true,
      typeCheck: true,
      denyWarnings: true,
      reportUnusedDisableDirectives: "error",
    },
    ignorePatterns: ["dist/**"],
  },
});
