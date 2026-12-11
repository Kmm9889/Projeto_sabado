import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import path from "node:path";
import cors from "cors";
import express, { type NextFunction, type Request, type Response } from "express";
import helmet from "helmet";
import { config } from "./config";
import { errorHandler, notFoundHandler } from "./middleware/errorHandler";
import { globalApiLimiter } from "./middleware/rateLimits";
import analyzeRouter from "./routes/analyze";
import chatRouter from "./routes/chat";
import healthRouter from "./routes/health";
import historyRouter from "./routes/history";
import researchRouter from "./routes/research";

const app = express();

const supabaseContentOrigins = config.supabaseUrl
  ? [config.supabaseUrl.replace(/\/$/, "")]
  : [];
const supabaseCspOrigins = [
  ...supabaseContentOrigins,
  "https://*.supabase.co",
];

app.disable("x-powered-by");
app.set("trust proxy", 1);

app.use((req, res, next) => {
  res.setHeader("X-Request-Id", randomUUID());
  if (config.nodeEnv !== "test") {
    const startedAt = Date.now();
    res.on("finish", () => {
      if (req.path.startsWith("/api")) {
        console.info(
          `[api] ${req.method} ${req.path} ${res.statusCode} ${Date.now() - startedAt}ms`,
        );
      }
    });
  }
  next();
});

app.use(
  helmet({
    contentSecurityPolicy:
      config.nodeEnv === "production"
        ? {
            directives: {
              defaultSrc: ["'self'"],
              scriptSrc: ["'self'", "'wasm-unsafe-eval'"],
              styleSrc: ["'self'", "'unsafe-inline'"],
              imgSrc: ["'self'", "data:", "blob:", ...supabaseCspOrigins],
              mediaSrc: ["'self'", "blob:"],
              connectSrc: [
                "'self'",
                "blob:",
                "data:",
                ...supabaseCspOrigins,
              ],
              workerSrc: ["'self'", "blob:"],
              fontSrc: ["'self'", "data:"],
              objectSrc: ["'none'"],
              frameAncestors: ["'none'"],
              baseUri: ["'self'"],
            },
          }
        : false,
    crossOriginEmbedderPolicy: false,
    crossOriginResourcePolicy: { policy: "cross-origin" },
  }),
);

const localOriginPattern = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/;
const privateNetworkPattern =
  /^https?:\/\/(10\.\d{1,3}\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3}|172\.(1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3})(:\d+)?$/;

app.use(
  cors({
    origin(origin, callback) {
      if (!origin) {
        callback(null, true);
        return;
      }
      const normalized = origin.replace(/\/$/, "");
      if (
        localOriginPattern.test(normalized) ||
        config.allowedOrigins.includes(normalized) ||
        (config.nodeEnv !== "production" && privateNetworkPattern.test(normalized))
      ) {
        callback(null, true);
        return;
      }
      callback(null, false);
    },
    methods: ["GET", "POST", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
    maxAge: 86_400,
  }),
);

app.use(express.json({ limit: "12mb" }));

app.use("/api", globalApiLimiter);
app.use("/api/health", healthRouter);
app.use("/api/analyze", analyzeRouter);
app.use("/api/history", historyRouter);
app.use("/api/research", researchRouter);
app.use("/api/chat", chatRouter);

app.use("/api", notFoundHandler);

if (config.nodeEnv === "production") {
  const distPath = path.resolve(process.cwd(), "dist");
  if (existsSync(distPath)) {
    app.use(
      express.static(distPath, {
        index: false,
        maxAge: "1h",
        setHeaders(res, filePath) {
          if (filePath.endsWith("index.html")) {
            res.setHeader("Cache-Control", "no-cache");
          }
          if (filePath.includes(`${path.sep}mediapipe${path.sep}`) || filePath.endsWith(".tflite")) {
            res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
          }
        },
      }),
    );

    app.use((req: Request, res: Response, next: NextFunction) => {
      if (req.method !== "GET" || !req.accepts("html")) {
        next();
        return;
      }
      res.sendFile(path.join(distPath, "index.html"));
    });
  } else {
    console.warn("[server] Pasta dist não encontrada. Execute `npm run build` antes de usar produção.");
  }
}

app.use(errorHandler);

export { app };
