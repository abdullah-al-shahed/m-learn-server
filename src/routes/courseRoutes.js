const express = require("express");
const {
  createCourse,
  getCourses,
  getCourseById,
  getAllCoursesAdmin,
} = require("../controllers/courseController");
const { protect, authorize } = require("../middleware/authMiddleware");

const router = express.Router();

router.get("/", getCourses);
router.get("/admin/all", protect, authorize("admin"), getAllCoursesAdmin);
router.get("/:id", getCourseById);
router.post("/", protect, authorize("admin"), createCourse);

module.exports = router;