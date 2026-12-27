const express = require("express");
const { protect, authorize } = require("../middleware/authMiddleware");
const { getStats } = require("../controllers/statsController");

const router = express.Router();

router.get("/stats", protect, authorize("admin"), getStats);

module.exports = router;