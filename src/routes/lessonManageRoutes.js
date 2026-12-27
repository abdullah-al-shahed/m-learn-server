const express = require("express");
const { protect, authorize } = require("../middleware/authMiddleware"); // copy the exact line from statsRoutes.js
const { updateLesson, deleteLesson } = require("../controllers/lessonManageController");

const router = express.Router();

router.patch("/:id", protect, authorize("admin"), updateLesson);
router.delete("/:id", protect, authorize("admin"), deleteLesson);

module.exports = router;