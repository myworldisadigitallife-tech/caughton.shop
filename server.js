const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const qr = require("qrcode-terminal");

const port = Number(process.env.PORT) || 3000;
const publicDir = __dirname;

function getLocalIp() {
  const interfaces = os.networkInterfaces();
  for (const entries of Object.values(interfaces)) {
    for (const entry of entries || []) {
      if (entry.family === "IPv4" && !entry.internal) return entry.address;
    }
  }
  return "127.0.0.1";
}

const contentTypes = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
};

const server = http.createServer((req, res) => {
  const url = new URL(req.url, "http://localhost");
  const requested = url.pathname === "/" ? "/index.html" : url.pathname;
  const filePath = path.resolve(publicDir, `.${decodeURIComponent(requested)}`);

  if (!filePath.startsWith(`${publicDir}${path.sep}`)) {
    res.writeHead(403);
    res.end("Forbidden");
    return;
  }

  fs.readFile(filePath, (error, content) => {
    if (error) {
      res.writeHead(404, { "Content-Type": "text/plain" });
      res.end("Not found");
      return;
    }
    res.writeHead(200, {
      "Content-Type": contentTypes[path.extname(filePath)] || "application/octet-stream",
    });
    res.end(content);
  });
});

server.listen(port, "0.0.0.0", () => {
  const ip = getLocalIp();
  const localUrl = `http://${ip}:${port}`;
  console.log("\n  Trio Market is online");
  console.log(`  Open on this computer: http://localhost:${port}`);
  console.log(`  Open on the same Wi-Fi: ${localUrl}\n`);
  console.log("  Scan to open on another device:\n");
  qr.generate(localUrl, { small: true });
  console.log("\n  Press Ctrl+C to stop the server.\n");
});
