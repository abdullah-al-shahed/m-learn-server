const express = require("express");
const {
  saveAnswers,
  submitAttempt,
} = require("../controllers/attemptController");
const {
  signPhotoUpload,
  registerPhoto,
  deletePhoto,
} = require("../controllers/photoController");
const {
  getMyAttempts,
  getMyResult,
  reviewAttempt,
  setShortMarks,
  setWrittenMarks,
} = require("../controllers/resultController");
const { protect, authorize } = require("../middleware/authMiddleware");

const router = express.Router();

// Student
router.get("/my", protect, authorize("student"), getMyAttempts);
router.patch("/:attemptId/answers", protect, authorize("student"), saveAnswers);
router.post("/:attemptId/photos/sign", protect, authorize("student"), signPhotoUpload);
router.post("/:attemptId/photos", protect, authorize("student"), registerPhoto);
router.delete("/:attemptId/photos", protect, authorize("student"), deletePhoto);
router.post("/:attemptId/submit", protect, authorize("student"), submitAttempt);
router.get("/:attemptId/result", protect, authorize("student"), getMyResult);

// Admin
router.get("/:attemptId/review", protect, authorize("admin"), reviewAttempt);
router.patch(
  "/:attemptId/short-marks",
  protect,
  authorize("admin"),
  setShortMarks
);
router.patch(
  "/:attemptId/written-marks",
  protect,
  authorize("admin"),
  setWrittenMarks
);

module.exports = router;
