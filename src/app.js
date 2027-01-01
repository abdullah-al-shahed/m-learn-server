require("dotenv").config();
const express = require("express");
const cors = require("cors");
const crypto = require("crypto");
const connectDB = require("./config/db");
const { finalizeExpiredAttempts } = require("./utils/attemptFinalize");

const app = express();

const parseOrigins = (value) =>
  String(value || "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);

const configuredOrigins = parseOrigins(process.env.CORS_ORIGINS);
const corsOptions = configuredOrigins.length
  ? {
      origin(origin, callback) {
        // Allow non-browser clients (no Origin header) and configured browser origins
        if (!origin || configuredOrigins.includes(origin)) {
          return callback(null, true);
        }
        return callback(null, false);
      },
    }
  : undefined;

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

app.use(cors(corsOptions));
app.use(express.json());

// Health check (no DB access)
app.get("/api/health", (req, res) => {
  res.json({ ok: true });
});

// Optional backstop sweep for serverless environments (requires CRON_SECRET)
app.get("/api/internal/sweep", requireCronSecret, async (req, res) => {
  try {
    const finalized = await finalizeExpiredAttempts();
    res.json({ finalized });
  } catch (error) {
    console.error("Sweep error:", error);
    res.status(500).json({ message: "Something went wrong" });
  }
});

app.post("/api/internal/sweep", requireCronSecret, async (req, res) => {
  try {
    const finalized = await finalizeExpiredAttempts();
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

module.exports = app;
