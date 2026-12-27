const express = require("express");
const { protect, authorize } = require("../middleware/authMiddleware");
const { updateCourse, deleteCourse } = require("../controllers/courseManageController");

const router = express.Router();

router.patch("/:id", protect, authorize("admin"), updateCourse);
router.delete("/:id", protect, authorize("admin"), deleteCourse);

module.exports = router;