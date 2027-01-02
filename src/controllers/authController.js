const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const User = require("../models/User");
const generateStudentId = require("../utils/generateStudentId");
const BLOCKED_ACCOUNT_RESPONSE = require("../utils/blockedAccount");
const { userDto } = require("../utils/userDto");
const { AVATAR_KEYS } = require("../utils/avatars");
const { getConfig, isConfigured, destroyByUrl } = require("../config/cloudinary");
const { hit, peek, reset } = require("../utils/rateLimit");

const MIN_PASSWORD_LENGTH = 6;
const MIN_NAME_LENGTH = 2;
const MAX_NAME_LENGTH = 60;
const MAX_PASSWORD_BYTES = 72;
const MAX_EMAIL_LENGTH = 100;
const MAX_PHONE_LENGTH = 20;
const MAX_NAME_INPUT_LENGTH = 80;

const SIGNIN_ID_LIMIT = 8;
const SIGNIN_IP_LIMIT = 60;
const SIGNIN_WINDOW_SEC = 15 * 60;
const SIGNUP_IP_LIMIT = Number.parseInt(process.env.RL_SIGNUP_MAX, 10) > 0
  ? Number.parseInt(process.env.RL_SIGNUP_MAX, 10)
  : 30;
const SIGNUP_WINDOW_SEC = 60 * 60;
const PASSWORD_USER_LIMIT = 10;
const PASSWORD_WINDOW_SEC = 15 * 60;

// Used to make sign-in timing less revealing when the account does not exist.
const DUMMY_PASSWORD_HASH =
  "$2b$10$CwTycUXWue0Thq9StjUM0uJ8lv7i9g8vQwQqk7q7j8u7n5rQ1mJmW";

const getClientIp = (req) => req.ip || "unknown";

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

const getPasswordStringError = (password, requiredMessage) => {
  if (typeof password !== "string" || !password) {
    return requiredMessage;
  }
  if (Buffer.byteLength(password, "utf8") > MAX_PASSWORD_BYTES) {
    return "Password is too long";
  }
  return null;
};

const isValidEmail = (email) =>
  /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

const normalizeIdentifier = (identifier) => {
  const trimmed = String(identifier).trim();
  if (trimmed.includes("@")) return trimmed.toLowerCase();
  return trimmed;
};

const buildToken = (user) =>
  jwt.sign(
    { id: user._id, role: user.role, tv: user.tokenVersion ?? 0 },
    process.env.JWT_SECRET,
    {
      expiresIn: process.env.JWT_EXPIRES_IN || "7d",
      algorithm: "HS256",
    }
  );

const signUp = async (req, res) => {
  try {
    const ip = getClientIp(req);
    const signupLimit = await hit(`signup:ip:${ip}`, SIGNUP_WINDOW_SEC);
    if (signupLimit.count > SIGNUP_IP_LIMIT) {
      res.set("Retry-After", String(signupLimit.retryAfterSec));
      return res.status(429).json({
        message: "Too many attempts. Please try again later.",
        code: "RATE_LIMITED",
        retryAfterSec: signupLimit.retryAfterSec,
      });
    }

    const { name, email, phone, guardianPhone, password } = req.body || {};

    if (!name || !email || !phone || !password) {
      return res
        .status(400)
        .json({ message: "Name, email, phone and password are required" });
    }

    if (typeof email !== "string" || typeof name !== "string" || typeof phone !== "string") {
      return res
        .status(400)
        .json({ message: "Name, email, phone and password are required" });
    }

    const passwordError = getPasswordStringError(password, "Name, email, phone and password are required");
    if (passwordError) {
      const statusMessage = passwordError === "Password is too long"
        ? passwordError
        : "Name, email, phone and password are required";
      return res.status(400).json({ message: statusMessage });
    }

    const nameError = getNameError(name);
    if (nameError) return res.status(400).json({ message: nameError });
    if (name.trim().length > MAX_NAME_INPUT_LENGTH) {
      return res.status(400).json({ message: "Name must be between 2 and 60 characters" });
    }
    const phoneError = getPhoneError(phone);
    if (phoneError) return res.status(400).json({ message: phoneError });

    const trimmedEmail = String(email).toLowerCase().trim();
    const trimmedPhone = String(phone).trim();
    if (trimmedEmail.length > MAX_EMAIL_LENGTH || !isValidEmail(trimmedEmail)) {
      return res.status(400).json({ message: "Invalid email" });
    }
    if (trimmedPhone.length > MAX_PHONE_LENGTH) {
      return res.status(400).json({ message: "Invalid phone" });
    }

    if (password.length < MIN_PASSWORD_LENGTH) {
      return res
        .status(400)
        .json({ message: "Password must be at least 6 characters" });
    }

    const trimmedName = String(name).trim();
    const trimmedGuardianPhone =
      typeof guardianPhone === "string" ? guardianPhone.trim() : "";

    const existing = await User.findOne({
      $or: [{ email: trimmedEmail }, { phone: trimmedPhone }],
    });
    if (existing) {
      return res
        .status(409)
        .json({ message: "An account with this email or phone already exists" });
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    const user = await User.create({
      name: trimmedName,
      email: trimmedEmail,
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

    if (typeof identifier !== "string" || typeof password !== "string") {
      return res
        .status(400)
        .json({ message: "Email or phone and password are required" });
    }

    const passwordError = getPasswordStringError(
      password,
      "Email or phone and password are required"
    );
    if (passwordError) {
      return res.status(400).json({ message: passwordError });
    }

    const id = String(identifier).trim();
    if (id.length > MAX_EMAIL_LENGTH && id.includes("@")) {
      return res.status(400).json({ message: "Invalid email/phone or password" });
    }

    const normalizedId = normalizeIdentifier(id);
    const ip = getClientIp(req);
    const idKey = `signin:id:${normalizedId}`;
    const ipKey = `signin:ip:${ip}`;

    const [idLimit, ipLimit] = await Promise.all([peek(idKey), peek(ipKey)]);
    const limited = idLimit.count >= SIGNIN_ID_LIMIT || ipLimit.count >= SIGNIN_IP_LIMIT;
    if (limited) {
      const retryAfterSec = Math.max(idLimit.retryAfterSec, ipLimit.retryAfterSec, 1);
      res.set("Retry-After", String(retryAfterSec));
      return res.status(429).json({
        message: "Too many attempts. Please try again later.",
        code: "RATE_LIMITED",
        retryAfterSec,
      });
    }

    const query = id.includes("@")
      ? { email: id.toLowerCase() }
      : { phone: id };

    const user = await User.findOne(query).select("+password");
    const passwordHash = user ? user.password : DUMMY_PASSWORD_HASH;
    const isMatch = await bcrypt.compare(password, passwordHash);

    if (!user || !isMatch) {
      const [idHit, ipHit] = await Promise.all([
        hit(idKey, SIGNIN_WINDOW_SEC),
        hit(ipKey, SIGNIN_WINDOW_SEC),
      ]);
      // If this failure reached the limit, respond 429 with the same shape.
      if (idHit.count >= SIGNIN_ID_LIMIT || ipHit.count >= SIGNIN_IP_LIMIT) {
        const retryAfterSec = Math.max(idHit.retryAfterSec, ipHit.retryAfterSec, 1);
        res.set("Retry-After", String(retryAfterSec));
        return res.status(429).json({
          message: "Too many attempts. Please try again later.",
          code: "RATE_LIMITED",
          retryAfterSec,
        });
      }
      return res.status(401).json({ message: "Invalid email/phone or password" });
    }

    // Only reveal blocked status after a correct password; admins are never blocked
    if (user.isBlocked && user.role !== "admin") {
      return res.status(403).json(BLOCKED_ACCOUNT_RESPONSE);
    }

    await reset(idKey);

    const token = buildToken(user);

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

    if (
      Buffer.byteLength(currentPassword, "utf8") > MAX_PASSWORD_BYTES ||
      Buffer.byteLength(newPassword, "utf8") > MAX_PASSWORD_BYTES
    ) {
      return res.status(400).json({ message: "Password is too long" });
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
      const key = `pwd:${user._id}`;
      const failed = await hit(key, PASSWORD_WINDOW_SEC);
      if (failed.count > PASSWORD_USER_LIMIT) {
        res.set("Retry-After", String(failed.retryAfterSec));
        return res.status(429).json({
          message: "Too many attempts. Please try again later.",
          code: "RATE_LIMITED",
          retryAfterSec: failed.retryAfterSec,
        });
      }
      return res.status(400).json({ message: "Current password is incorrect" });
    }

    const hashedPassword = await bcrypt.hash(newPassword, 10);
    const updated = await User.findByIdAndUpdate(
      user._id,
      {
        $set: { password: hashedPassword, mustChangePassword: false },
        $inc: { tokenVersion: 1 },
      },
      { returnDocument: "after" }
    );

    await reset(`pwd:${user._id}`);

    const token = buildToken(updated);
    res.json({ message: "Password updated", user: userDto(updated), token });
  } catch (error) {
    console.error("Update password error:", error);
    res.status(500).json({ message: "Something went wrong" });
  }
};

module.exports = { signUp, signIn, getMe, updateProfile, updatePassword };
