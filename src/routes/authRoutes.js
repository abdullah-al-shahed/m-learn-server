const express = require("express");
const { signUp, signIn, getMe, updateProfile, updatePassword } = require("../controllers/authController");
const { signProfilePhotoUpload } = require("../controllers/uploadController");
const { protect } = require("../middleware/authMiddleware");

const router = express.Router();

router.post("/sign-up", signUp);
router.post("/sign-in", signIn);
router.get("/me", protect, getMe);
router.patch("/profile", protect, updateProfile);
router.patch("/password", protect, updatePassword);
router.post("/photo/sign", protect, signProfilePhotoUpload);

module.exports = router;