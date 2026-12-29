const express = require("express");
const { protect, authorize } = require("../middleware/authMiddleware");
const {
  listResources,
  createResource,
  updateResource,
  deleteResource,
} = require("../controllers/adminResourceController");

const router = express.Router();

router.get("/", protect, authorize("admin"), listResources);
router.post("/", protect, authorize("admin"), createResource);
router.patch("/:id", protect, authorize("admin"), updateResource);
router.delete("/:id", protect, authorize("admin"), deleteResource);

module.exports = router;
