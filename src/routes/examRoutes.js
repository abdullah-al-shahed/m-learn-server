const express = require("express");
const {
  createExam,
  getPublicExams,
  getAllExamsAdmin,
  updateExam,
  getExamUsage,
  deleteExam,
} = require("../controllers/examController");
const { protect, authorize } = require("../middleware/authMiddleware");
const { startExam } = require("../controllers/attemptController");
const { getExamAttempts } = require("../controllers/resultController");

const router = express.Router();

router.get("/", getPublicExams);

router.get("/admin/all", protect, authorize("admin"), getAllExamsAdmin);
router.post("/", protect, authorize("admin"), createExam);
router.get("/:id/usage", protect, authorize("admin"), getExamUsage);
router.patch("/:id", protect, authorize("admin"), updateExam);
router.delete("/:id", protect, authorize("admin"), deleteExam);
router.post("/:examId/start", protect, authorize("student"), startExam);
router.get("/:examId/attempts", protect, authorize("admin"), getExamAttempts);

module.exports = router;