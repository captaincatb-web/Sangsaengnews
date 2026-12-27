import { createReadStream, existsSync, readFileSync, statSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig, type Connect, type Plugin } from "vite";
import react from "@vitejs/plugin-react";

const SITE = fileURLToPath(new URL("../site/", import.meta.url));
const MIME: Record<string, string> = { ".css": "text/css", ".js": "application/javascript; charset=utf-8", ".woff2": "font/woff2", ".woff": "font/woff", ".svg": "image/svg+xml" };

/** 본 사이트의 머리글·바닥글·공용 스타일을 홈(../site/index.html)에서 빌드할 때 그대로 가져온다. 여기서 따로 고치지 않는다. */
function siteShell(): Plugin {
  const up = (html: string) => html.replace(/(href|src)="(?!https?:|data:|#|\/|\.\.\/)(?:\.\/)?([^"]*)"/g, '$1="../$2"');
  const pick = (html: string, re: RegExp, what: string) => {
    const m = re.exec(html);
    if (!m) throw new Error(`본 사이트 홈에서 ${what}을(를) 찾지 못했습니다`);
    return m[0];
  };
  // 배포에서는 상위 폴더(../)가 본 사이트다. 로컬 미리보기에서는 같은 파일을 ../site 에서 내준다.
  const serve: Connect.NextHandleFunction = (req, res, next) => {
    const path = normalize(decodeURIComponent((req.url ?? "").split("?")[0])).replace(/^(\.\.[/\\])+/, "");
    const file = join(SITE, path), type = MIME[extname(file)];
    if (type && /^\/(?:vendor\/|[\w.-]+$)/.test(path) && existsSync(file) && statSync(file).isFile()) { res.setHeader("Content-Type", type); createReadStream(file).pipe(res); } else next();
  };
  return {
    name: "site-shell",
    configureServer(s) { s.middlewares.use(serve); },
    configurePreviewServer(s) { s.middlewares.use(serve); },
    transformIndexHtml: {
      order: "post",
      handler(html) {
        const home = readFileSync(join(SITE, "index.html"), "utf8");
        let header = pick(home, /<header class="krds-header">[\s\S]*?<\/header>/, "머리글").replace(/ aria-current="page"/g, "").replace(/ class="site-section-active"/g, "");
        const self = '<a href="semi-atlas/">', at = header.indexOf(self);
        if (at < 0) throw new Error("홈의 주 메뉴에 SEMI ATLAS 가 없습니다");
        const section = header.lastIndexOf("<details>", at);
        header = header.slice(0, section) + '<details class="site-section-active">' + header.slice(section + "<details>".length).replace(self, '<a href="./" aria-current="page">');
        header = up(header).replace('href="../" aria-current="page"', 'href="./" aria-current="page"');
        const head = [
          pick(home, /<link rel="icon"[^>]*>/, "아이콘"),
          ...["vendor/phosphor/style.css", "theme.page.css", "navigation.shared.css", "sidebar.shared.css"].map((f) => pick(home + '<link rel="stylesheet" href="sidebar.shared.css">', new RegExp(`<link rel="stylesheet" href="${f.replace(/[.]/g, "\\.")}[^"]*">`), f)),
          pick(home, /<script src="theme\.page\.js[^>]*><\/script>/, "화면 모드"),
        ].map(up).join("\n    ");
        const foot = [pick(home, /<footer class="site-footer">[\s\S]*?<\/footer>/, "바닥글"), pick(home, /<script src="site-menu\.js[^>]*><\/script>/, "메뉴 동작"), pick(home, /<script src="visit\.js[^>]*><\/script>/, "방문 집계")].map(up).join("\n    ");
        return html.replace("<!--site-head-->", () => head).replace("<!--site-header-->", () => header).replace("<!--site-footer-->", () => foot);
      },
    },
  };
}

export default defineConfig({
  base: "./",
  plugins: [react(), siteShell()],
  build: {
    chunkSizeWarningLimit: 1600,
    rollupOptions: { output: { manualChunks: { echarts: ["echarts"], cytoscape: ["cytoscape"] } } },
  },
  test: { environment: "node", include: ["tests/**/*.test.ts"] },
} as never);
