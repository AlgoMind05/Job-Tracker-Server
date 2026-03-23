import "dotenv/config";
import express from "express";
import cors from "cors";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { authRouter } from "./routes/auth.js";
import { profilesRouter } from "./routes/profiles.js";
import { jobsRouter } from "./routes/jobs.js";
import { dashboardRouter } from "./routes/dashboard.js";
import { recordingsRouter } from "./routes/recordings.js";
import { tasksRouter } from "./routes/tasks.js";
import { quotesRouter } from "./routes/quotes.js";

const PORT = Number(process.env.PORT || 8787);
const WEB_ORIGIN = process.env.WEB_ORIGIN || "http://localhost:5173";
const isProd = process.env.NODE_ENV === "production";
const HOST = process.env.HOST || (isProd ? "0.0.0.0" : "127.0.0.1");

function parseAllowedOrigins(raw: string): string[] {
  return raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

function isOriginAllowed(origin: string, allowed: string[]) {
  if (!origin) return true;
  if (allowed.includes("*")) return true;
  if (allowed.includes(origin)) return true;

  let host = "";
  try {
    host = new URL(origin).hostname;
  } catch {
    return false;
  }

  for (const entry of allowed) {
    if (!entry.startsWith("*.")) continue;
    const domain = entry.slice(2);
    if (domain && (host === domain || host.endsWith(`.${domain}`))) return true;
  }
  return false;
}

const app = express();
const allowedOrigins = parseAllowedOrigins(WEB_ORIGIN);
app.use(
  cors({
    // In dev we reflect the request origin (so localhost/127.0.0.1 both work)
    origin: isProd
      ? (origin, cb) => cb(null, isOriginAllowed(origin || "", allowedOrigins))
      : true,
    credentials: false,
    allowedHeaders: ["content-type", "authorization"],
  }),
);
app.use(express.json({ limit: "2mb" }));

// Static uploads
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
app.use("/uploads", express.static(path.join(__dirname, "..", "uploads")));

app.get("/api/health", (_req, res) => res.json({ ok: true }));
app.use("/api/auth", authRouter);
app.use("/api/profiles", profilesRouter);
app.use("/api/jobs", jobsRouter);
app.use("/api/dashboard", dashboardRouter);
app.use("/api/recordings", recordingsRouter);
app.use("/api/tasks", tasksRouter);
app.use("/api/quotes", quotesRouter);

const server = app.listen(PORT, HOST, () => {
  // eslint-disable-next-line no-console
  console.log(`API listening on http://${HOST}:${PORT}`);
});

server.on("error", (err: any) => {
  if (err?.code === "EADDRINUSE") {
    // eslint-disable-next-line no-console
    console.error(
      `Port ${PORT} is already in use. Close the other dev server (node/tsx) and try again, or set PORT to a different value.`,
    );
    process.exit(1);
  }
  throw err;
});

