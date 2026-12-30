const Visit = require("../models/Visit");
const User = require("../models/User");
const Course = require("../models/Course");
const Exam = require("../models/Exam");
const Attempt = require("../models/Attempt");
const dhakaDay = require("../utils/dhakaDay");
const { finalizeExpiredAttempts } = require("../utils/attemptFinalize");

// A visitor counts as "active" if we heard from them in the last 75 seconds
const ACTIVE_WINDOW_MS = 75 * 1000;

// Admin: numbers for the overview page
const getStats = async (req, res) => {
  try {
    await finalizeExpiredAttempts();

    const cutoff = new Date(Date.now() - ACTIVE_WINDOW_MS);

    const [todayVisitors, activeIds, totalStudents, totalCourses, publishedExams, needsMarking] =
      await Promise.all([
        Visit.countDocuments({ day: dhakaDay() }),
        // distinct, so someone active across midnight is not counted twice
        Visit.distinct("visitorId", { lastSeen: { $gte: cutoff } }),
        User.countDocuments({ role: "student" }),
        Course.countDocuments({}),
        Exam.countDocuments({ isPublished: true }),
        Attempt.countDocuments({ status: "submitted", needsReview: true }),
      ]);

    res.json({
      todayVisitors,
      activeNow: activeIds.length,
      totalStudents,
      totalCourses,
      publishedExams,
      needsMarking,
    });
  } catch (error) {
    console.error("Get stats error:", error);
    res.status(500).json({ message: "Something went wrong" });
  }
};

module.exports = { getStats };
