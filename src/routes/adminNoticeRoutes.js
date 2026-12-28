const express = require("express");
const { protect, authorize } = require("../middleware/authMiddleware");
const { list, create, update, remove } = require("../controllers/adminNoticeController");

const router = express.Router();

router.get("/", protect, authorize("admin"), list);
router.post("/", protect, authorize("admin"), create);
router.patch("/:id", protect, authorize("admin"), update);
router.delete("/:id", protect, authorize("admin"), remove);

module.exports = router;
