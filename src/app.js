require("dotenv").config();
const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const crypto = require("crypto");
const connectDB = require("./config/db");
const { finalizeExpiredAttempts } = require("./utils/attemptFinalize");

if (process.env.NODE_ENV === "production" && !process.env.JWT_SECRET) {
  throw new Error("JWT_SECRET is required in production");
}
if (process.env.JWT_SECRET && process.env.JWT_SECRET.length < 32) {
  console.warn("WARNING: JWT_SECRET is shorter than 32 characters. Use a longer secret.");
}

const app = express();
app.disable("x-powered-by");
app.set("trust proxy", 1);

const normalizeOrigin = (origin) =>
  String(origin || "")
    .trim()
    .replace(/\/$/, "")
    .toLowerCase();

const parseOrigins = (value) =>
  String(value || "")
    .split(",")
    .map((origin) => normalizeOrigin(origin))
    .filter(Boolean);

const configuredOrigins = parseOrigins(process.env.CORS_ORIGINS);
const configuredOriginSet = new Set(configuredOrigins);

if (process.env.NODE_ENV === "production" && configuredOriginSet.size === 0) {
  console.warn(
    "WARNING: CORS_ORIGINS is not set in production. Browser cross-origin requests are blocked until CORS_ORIGINS is set to the exact client origin(s) (comma-separated, no trailing slash). Requests with no Origin header are still allowed."
  );
}

const corsOptions = {
  origin(origin, callback) {
    // Allow non-browser clients (no Origin header).
    if (!origin) return callback(null, true);

    const normalized = normalizeOrigin(origin);

    if (configuredOriginSet.size > 0) {
      return callback(null, configuredOriginSet.has(normalized));
    }

    // Outside production keep permissive behaviour for local/dev use.
    if (process.env.NODE_ENV !== "production") {
      return callback(null, true);
    }

    // Production without configured origins: reject browser origins.
    return callback(null, false);
  },
};

const safeEqual = (a, b) => {
  const left = Buffer.from(String(a));
  const right = Buffer.from(String(b));
  if (left.length !== right.length) return false;
  return crypto.timingSafeEqual(left, right);
};

const requireCronSecret = (req, res, next) => {
  const secret = process.env.CRON_SECRET;
  if (!secret) return res.status(404).json({ message: "Not found" });

  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!token || !safeEqual(token, secret)) {
    return res.status(401).json({ message: "Unauthorized" });
  }

  next();
};

app.use(helmet());
app.use(cors(corsOptions));
app.use(express.json({ limit: "100kb" }));

// Health check (no DB access)
app.get("/api/health", (req, res) => {
  res.json({ ok: true });
});

// Optional backstop sweep for serverless environments (requires CRON_SECRET)
app.get("/api/internal/sweep", requireCronSecret, async (req, res) => {
  try {
    const finalized = await finalizeExpiredAttempts(new Date(), 200);
    res.json({ finalized });
  } catch (error) {
    console.error("Sweep error:", error);
    res.status(500).json({ message: "Something went wrong" });
  }
});

app.post("/api/internal/sweep", requireCronSecret, async (req, res) => {
  try {
    const finalized = await finalizeExpiredAttempts(new Date(), 200);
    res.json({ finalized });
  } catch (error) {
    console.error("Sweep error:", error);
    res.status(500).json({ message: "Something went wrong" });
  }
});

// Ensure DB is connected before handling API requests
app.use("/api", async (req, res, next) => {
  if (req.path === "/health") return next();
  try {
    await connectDB();
    return next();
  } catch (error) {
    console.error("Database unavailable:", error.message);
    return res.status(503).json({ message: "Database unavailable" });
  }
});

// Test route
app.get("/", (req, res) => {
  res.json({ message: "Mamun's Learning Academy server is running" });
});

// Routes
app.use("/api/auth", require("./routes/authRoutes"));
app.use("/api/student", require("./routes/studentRoutes"));
app.use("/api/courses", require("./routes/courseRoutes"));
app.use("/api/courses/:courseId/lessons", require("./routes/lessonRoutes"));
app.use("/api/courses", require("./routes/courseManageRoutes"));
app.use("/api/lessons", require("./routes/lessonManageRoutes"));
app.use("/api/enrollments", require("./routes/enrollmentRoutes"));
app.use("/api/exams", require("./routes/examRoutes"));
app.use("/api/exams/:examId/questions", require("./routes/questionRoutes"));
app.use("/api/attempts", require("./routes/attemptRoutes"));
app.use("/api/track", require("./routes/trackRoutes"));
app.use("/api/content", require("./routes/contentRoutes"));
app.use("/api/resources", require("./routes/resourceRoutes"));
app.use("/api/admin", require("./routes/statsRoutes"));
app.use("/api/admin/students", require("./routes/adminStudentRoutes"));
app.use("/api/admin/reviews", require("./routes/adminReviewRoutes"));
app.use("/api/admin/faqs", require("./routes/adminFaqRoutes"));
app.use("/api/admin/notices", require("./routes/adminNoticeRoutes"));
app.use("/api/admin/settings", require("./routes/adminSettingsRoutes"));
app.use("/api/admin/resources", require("./routes/adminResourceRoutes"));
app.use("/api/admin/uploads", require("./routes/adminUploadRoutes"));

// JSON 404 for unknown API paths
app.use("/api", (req, res) => {
  res.status(404).json({ message: "Not found" });
});

// Final JSON error handler (never leaks stack traces or request bodies)
app.use((err, req, res, next) => {
  if (err && (err.type === "entity.parse.failed" || (err instanceof SyntaxError && err.status === 400 && "body" in err))) {
    return res.status(400).json({ message: "Invalid JSON" });
  }
  if (err && (err.type === "entity.too.large" || err.status === 413)) {
    return res.status(413).json({ message: "Request too large" });
  }
  console.error("Unhandled error:", err && err.message ? err.message : "Unknown error");
  return res.status(500).json({ message: "Something went wrong" });
});

module.exports = app;
