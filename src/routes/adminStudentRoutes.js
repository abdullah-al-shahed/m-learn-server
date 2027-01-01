const express = require("express");
const { protect, authorize } = require("../middleware/authMiddleware");
const {
  listStudents,
  setStudentBlocked,
  deleteStudentPhoto,
  resetStudentPassword,
} = require("../controllers/adminStudentController");

const router = express.Router();

router.get("/", protect, authorize("admin"), listStudents);
router.patch("/:id/block", protect, authorize("admin"), setStudentBlocked);
router.post("/:id/reset-password", protect, authorize("admin"), resetStudentPassword);
router.delete("/:id/photo", protect, authorize("admin"), deleteStudentPhoto);

module.exports = router;
