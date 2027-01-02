const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const User = require("../models/User");
const generateStudentId = require("../utils/generateStudentId");
const BLOCKED_ACCOUNT_RESPONSE = require("../utils/blockedAccount");
const { userDto } = require("../utils/userDto");
const { AVATAR_KEYS } = require("../utils/avatars");
const { getConfig, isConfigured, destroyByUrl } = require("../config/cloudinary");

const MIN_PASSWORD_LENGTH = 6;
const MIN_NAME_LENGTH = 2;
const MAX_NAME_LENGTH = 60;

const getNameError = (name) => {
  if (typeof name !== "string") return "Name is required";
  const trimmed = name.trim();
  if (trimmed.length < MIN_NAME_LENGTH || trimmed.length > MAX_NAME_LENGTH) {
    return "Name must be between 2 and 60 characters";
  }
  return null;
};

const getPhoneError = (phone) => {
  if (typeof phone !== "string" || !phone.trim()) {
    return "Phone is required";
  }
  return null;
};
const signUp = async (req, res) => {
  try {
    const { name, email, phone, guardianPhone, password } = req.body || {};

    if (!name || !email || !phone || !password) {
      return res
        .status(400)
        .json({ message: "Name, email, phone and password are required" });
    }

    const nameError = getNameError(name);
    if (nameError) return res.status(400).json({ message: nameError });
    const phoneError = getPhoneError(phone);
    if (phoneError) return res.status(400).json({ message: phoneError });

    if (password.length < MIN_PASSWORD_LENGTH) {
      return res
        .status(400)
        .json({ message: "Password must be at least 6 characters" });
    }

    const trimmedName = String(name).trim();
    const trimmedPhone = String(phone).trim();
    const trimmedGuardianPhone =
      typeof guardianPhone === "string" ? guardianPhone.trim() : "";

    const existing = await User.findOne({
      $or: [{ email: String(email).toLowerCase().trim() }, { phone: trimmedPhone }],
    });
    if (existing) {
      return res
        .status(409)
        .json({ message: "An account with this email or phone already exists" });
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    const user = await User.create({
      name: trimmedName,
      email: String(email).toLowerCase().trim(),
      phone: trimmedPhone,
      guardianPhone: trimmedGuardianPhone,
      password: hashedPassword,
      studentId: await generateStudentId(),
    });

    res.status(201).json({
      message: "Account created successfully",
      user: userDto(user),
    });
  } catch (error) {
    if (error.code === 11000) {
      return res
        .status(409)
        .json({ message: "An account with this email or phone already exists" });
    }
    if (error.name === "ValidationError") {
      return res.status(400).json({ message: error.message });
    }

    console.error("Sign-up error:", error);
    res.status(500).json({ message: "Something went wrong" });
  }
};

const signIn = async (req, res) => {
  try {
    const { identifier, password } = req.body || {};

    if (!identifier || !password) {
      return res
        .status(400)
        .json({ message: "Email or phone and password are required" });
    }

    const id = String(identifier).trim();
    const query = id.includes("@")
      ? { email: id.toLowerCase() }
      : { phone: id };

    const user = await User.findOne(query).select("+password");
    const isMatch = user ? await bcrypt.compare(password, user.password) : false;

    if (!isMatch) {
      return res.status(401).json({ message: "Invalid email/phone or password" });
    }

    // Only reveal blocked status after a correct password; admins are never blocked
    if (user.isBlocked && user.role !== "admin") {
      return res.status(403).json(BLOCKED_ACCOUNT_RESPONSE);
    }

    const token = jwt.sign(
      { id: user._id, role: user.role },
      process.env.JWT_SECRET,
      { expiresIn: process.env.JWT_EXPIRES_IN || "7d" }
    );

    res.json({
      message: "Signed in successfully",
      token,
      user: userDto(user),
    });
  } catch (error) {
    console.error("Sign-in error:", error);
    res.status(500).json({ message: "Something went wrong" });
  }
};

const getMe = async (req, res) => {
  res.json({ user: userDto(req.user) });
};

const updateProfile = async (req, res) => {
  try {
    const body = req.body || {};
    const update = {};

    if (body.name !== undefined) {
      const nameError = getNameError(body.name);
      if (nameError) return res.status(400).json({ message: nameError });
      update.name = String(body.name).trim();
    }

    if (body.phone !== undefined) {
      const phoneError = getPhoneError(body.phone);
      if (phoneError) return res.status(400).json({ message: phoneError });
      update.phone = String(body.phone).trim();
    }

    if (body.guardianPhone !== undefined) {
      if (typeof body.guardianPhone !== "string") {
        return res.status(400).json({ message: "Guardian phone must be a string" });
      }
      update.guardianPhone = body.guardianPhone.trim();
    }

    if (body.avatar !== undefined) {
      if (typeof body.avatar !== "string") {
        return res.status(400).json({ message: "Avatar must be a string" });
      }
      const avatar = body.avatar.trim();
      if (avatar !== "" && !AVATAR_KEYS.includes(avatar)) {
        return res.status(400).json({ message: "Invalid avatar" });
      }
      update.avatar = avatar;
    }

    if (body.photo !== undefined) {
      if (typeof body.photo !== "string") {
        return res.status(400).json({ message: "Invalid photo" });
      }
      const photo = body.photo.trim();
      if (photo !== "") {
        if (!isConfigured()) {
          return res.status(503).json({ message: "Photo upload is not configured" });
        }
        const config = getConfig();
        let parsed;
        try {
          parsed = new URL(photo);
        } catch {
          return res.status(400).json({ message: "Invalid photo" });
        }
        const folderPrefix = `${config.folder}/profiles/${req.user._id}/`;
        if (
          parsed.protocol !== "https:" ||
          parsed.hostname !== "res.cloudinary.com" ||
          !config.cloudName ||
          !parsed.pathname.includes(`/${config.cloudName}/`) ||
          !parsed.pathname.includes(`/${folderPrefix}`)
        ) {
          return res.status(400).json({ message: "Invalid photo" });
        }
      }
      update.photo = photo;
    }

    if (Object.keys(update).length === 0) {
      return res.json({ user: userDto(req.user) });
    }

    if (update.phone) {
      const existing = await User.findOne({
        _id: { $ne: req.user._id },
        phone: update.phone,
      });
      if (existing) {
        return res
          .status(409)
          .json({ message: "An account with this phone already exists" });
      }
    }

    const oldPhoto = typeof req.user.photo === "string" ? req.user.photo : "";

    const user = await User.findByIdAndUpdate(
      req.user._id,
      { $set: update },
      { returnDocument: "after", runValidators: true }
    );
    if (!user) {
      return res.status(401).json({ message: "User no longer exists" });
    }

    if (Object.prototype.hasOwnProperty.call(update, "photo") && oldPhoto && oldPhoto !== user.photo) {
      await destroyByUrl(oldPhoto);
    }

    res.json({ user: userDto(user) });
  } catch (error) {
    if (error.code === 11000) {
      return res
        .status(409)
        .json({ message: "An account with this phone already exists" });
    }
    if (error.name === "ValidationError") {
      return res.status(400).json({ message: error.message });
    }
    console.error("Update profile error:", error);
    res.status(500).json({ message: "Something went wrong" });
  }
};

const updatePassword = async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body || {};

    if (typeof currentPassword !== "string" || typeof newPassword !== "string") {
      return res
        .status(400)
        .json({ message: "Current password and new password are required" });
    }

    if (newPassword.length < MIN_PASSWORD_LENGTH) {
      return res
        .status(400)
        .json({ message: "Password must be at least 6 characters" });
    }

    if (currentPassword === newPassword) {
      return res
        .status(400)
        .json({ message: "New password must be different" });
    }

    const user = await User.findById(req.user._id).select("+password");
    if (!user) {
      return res.status(401).json({ message: "User no longer exists" });
    }

    const isMatch = await bcrypt.compare(currentPassword, user.password);
    if (!isMatch) {
      return res.status(400).json({ message: "Current password is incorrect" });
    }

    user.password = await bcrypt.hash(newPassword, 10);
    user.mustChangePassword = false;
    await user.save();

    res.json({ message: "Password updated", user: userDto(user) });
  } catch (error) {
    console.error("Update password error:", error);
    res.status(500).json({ message: "Something went wrong" });
  }
};

module.exports = { signUp, signIn, getMe, updateProfile, updatePassword };