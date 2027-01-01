const express = require("express");
const { protect, authorize } = require("../middleware/authMiddleware");
const {
  listStudents,
  setStudentBlocked,
  deleteStudentPhoto,
  resetStudentPassword,
  getStudentUsage,
  deleteStudent,
} = require("../controllers/adminStudentController");

const router = express.Router();

router.get("/", protect, authorize("admin"), listStudents);
router.get("/:id/usage", protect, authorize("admin"), getStudentUsage);
router.patch("/:id/block", protect, authorize("admin"), setStudentBlocked);
router.post("/:id/reset-password", protect, authorize("admin"), resetStudentPassword);
router.delete("/:id/photo", protect, authorize("admin"), deleteStudentPhoto);
router.delete("/:id", protect, authorize("admin"), deleteStudent);

module.exports = router;
