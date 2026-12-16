import { defineConfig, type ProxyOptions } from "vite";

// api.vatsim.net sends no Access-Control-Allow-Origin header, so the browser cannot
// call it cross-origin. Both here and in production (deploy/nginx.conf) the page calls
// /vatsim-api/... on its own origin and the server forwards it, without the browser's
// Origin, Referer and Cookie headers.
const vatsimApi: ProxyOptions = {
  target: "https://api.vatsim.net",
  changeOrigin: true,
  secure: true,
  rewrite: path => path.replace(/^\/vatsim-api/, ""),
  configure: proxy => {
    proxy.on("proxyReq", request => {
      for (const header of ["origin", "referer", "cookie"]) request.removeHeader(header);
      request.setHeader("user-agent", "VATSIM-Quarterly-ATC-Activity/2.0");
    });
  },
};

export default defineConfig({
  server: { proxy: { "/vatsim-api": vatsimApi } },
  preview: { proxy: { "/vatsim-api": vatsimApi } },
  build: { target: "es2022" },
});
