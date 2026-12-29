const express = require("express");
const { protect } = require("../middleware/authMiddleware");
const { getStudentSummary } = require("../controllers/studentController");

const router = express.Router();

router.get("/summary", protect, getStudentSummary);

module.exports = router;
