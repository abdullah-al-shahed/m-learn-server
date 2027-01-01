const express = require("express");
const { protect, authorize } = require("../middleware/authMiddleware");
const { signAdminUpload } = require("../controllers/uploadController");

const router = express.Router();

router.post("/sign", protect, authorize("admin"), signAdminUpload);

module.exports = router;
