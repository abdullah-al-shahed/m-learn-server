const express = require("express");
const { protect, authorize } = require("../middleware/authMiddleware");
const {
  listStudents,
  setStudentBlocked,
  deleteStudentPhoto,
} = require("../controllers/adminStudentController");

const router = express.Router();

router.get("/", protect, authorize("admin"), listStudents);
router.patch("/:id/block", protect, authorize("admin"), setStudentBlocked);
router.delete("/:id/photo", protect, authorize("admin"), deleteStudentPhoto);

module.exports = router;
