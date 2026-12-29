const express = require("express");
const { protect } = require("../middleware/authMiddleware");
const { listResources } = require("../controllers/resourceController");

const router = express.Router();

router.get("/", protect, listResources);

module.exports = router;
