const crypto = require("crypto");
const bcrypt = require("bcryptjs");
const mongoose = require("mongoose");
const User = require("../models/User");
const Attempt = require("../models/Attempt");
const Enrollment = require("../models/Enrollment");
const { destroyByUrl, destroyManyByPublicIds, publicIdFromUrl } = require("../config/cloudinary");
const { isObjectId } = require("../utils/validators");
const { auditLog } = require("../utils/auditLog");

const ONLINE_WINDOW_MS = 2 * 60 * 1000;
const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 100;

const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Student shape returned to the admin panel
const toStudent = (user, now = Date.now()) => {
  const lastActiveAt = user.lastActiveAt ? new Date(user.lastActiveAt) : null;
  const createdAt = user.createdAt
    ? new Date(user.createdAt)
    : user._id && typeof user._id.getTimestamp === "function"
      ? user._id.getTimestamp()
      : null;

  return {
    _id: String(user._id),
    studentId: user.studentId || null,
    name: user.name,
    phone: user.phone,
    guardianPhone: user.guardianPhone || null,
    email: user.email || null,
    photo: user.photo || "",
    isBlocked: Boolean(user.isBlocked),
    blockedReason: user.blockedReason || null,
    blockedAt: user.blockedAt ? new Date(user.blockedAt).toISOString() : null,
    lastActiveAt: lastActiveAt ? lastActiveAt.toISOString() : null,
    isOnline: Boolean(lastActiveAt && now - lastActiveAt.getTime() <= ONLINE_WINDOW_MS),
    createdAt: createdAt ? createdAt.toISOString() : null,
  };
};

// Admin: paginated student list with search and status filter
const listStudents = async (req, res) => {
  try {
    const filter = { role: "student" };

    const status = String(req.query.status || "all");
    if (status === "active") filter.isBlocked = { $ne: true };
    if (status === "blocked") filter.isBlocked = true;

    const search = String(req.query.search || "").trim().slice(0, 100);
    if (search) {
      const regex = new RegExp(escapeRegex(search), "i");
      filter.$or = ["name", "phone", "email", "studentId"].map((field) => ({
        [field]: regex,
      }));
    }

    const parsedPage = Number.parseInt(req.query.page, 10);
    const parsedLimit = Number.parseInt(req.query.limit, 10);
    const page = Number.isInteger(parsedPage) && parsedPage > 0 ? parsedPage : 1;
    const validLimit =
      Number.isInteger(parsedLimit) && parsedLimit > 0
        ? parsedLimit
        : DEFAULT_LIMIT;
    const limit = Math.min(validLimit, MAX_LIMIT);

    const total = await User.countDocuments(filter);
    const users = await User.find(filter)
      .sort({ lastActiveAt: -1, createdAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit);

    const now = Date.now();
    res.json({
      students: users.map((user) => toStudent(user, now)),
      page,
      pages: Math.ceil(total / limit),
      total,
    });
  } catch (error) {
    console.error("List students error:", error);
    res.status(500).json({ message: "Something went wrong" });
  }
};

// Admin: block or unblock a student
const setStudentBlocked = async (req, res) => {
  try {
    const { id } = req.params;
    if (!isObjectId(id)) {
      return res.status(404).json({ message: "Student not found" });
    }

    const student = await User.findOne({ _id: id, role: "student" });
    if (!student) {
      return res.status(404).json({ message: "Student not found" });
    }

    const { blocked, reason } = req.body || {};
    if (typeof blocked !== "boolean") {
      return res.status(400).json({ message: "blocked must be a boolean" });
    }

    const update = {
      isBlocked: blocked,
      blockedAt: blocked ? new Date() : null,
      blockedReason: null,
    };

    if (blocked && reason !== undefined && reason !== null) {
      if (typeof reason !== "string" || reason.trim().length > 200) {
        return res
          .status(400)
          .json({ message: "Reason must be at most 200 characters" });
      }
      update.blockedReason = reason.trim() || null;
    }

    const updated = await User.findOneAndUpdate(
      { _id: id, role: "student" },
      { $set: update },
      { returnDocument: "after", runValidators: true }
    );
    if (!updated) {
      return res.status(404).json({ message: "Student not found" });
    }

    auditLog(req, blocked ? "student.block" : "student.unblock", updated._id);
    res.json({ student: toStudent(updated) });
  } catch (error) {
    if (error.name === "ValidationError") {
      return res.status(400).json({ message: error.message });
    }
    console.error("Set student blocked error:", error);
    res.status(500).json({ message: "Something went wrong" });
  }
};

const deleteStudentPhoto = async (req, res) => {
  try {
    const { id } = req.params;
    if (!isObjectId(id)) {
      return res.status(404).json({ message: "Student not found" });
    }

    const student = await User.findOne({ _id: id, role: "student" });
    if (!student) {
      return res.status(404).json({ message: "Student not found" });
    }

    const oldPhoto = typeof student.photo === "string" ? student.photo : "";
    if (oldPhoto) {
      await destroyByUrl(oldPhoto);
    }

    if (student.photo) {
      student.photo = "";
      await student.save();
    }

    auditLog(req, "student.photo.delete", student._id);
    res.json({ message: "Photo removed" });
  } catch (error) {
    console.error("Delete student photo error:", error);
    res.status(500).json({ message: "Something went wrong" });
  }
};
const TEMP_PASSWORD_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const TEMP_PASSWORD_LENGTH = 8;

const generateTemporaryPassword = () => {
  let value = "";
  for (let i = 0; i < TEMP_PASSWORD_LENGTH; i += 1) {
    value += TEMP_PASSWORD_ALPHABET[crypto.randomInt(0, TEMP_PASSWORD_ALPHABET.length)];
  }
  return value;
};

// Admin: generate a temporary password for a student (shown once)
const resetStudentPassword = async (req, res) => {
  try {
    const { id } = req.params;
    if (!isObjectId(id)) {
      return res.status(404).json({ message: "Student not found" });
    }

    const student = await User.findById(id).select("name phone studentId role");
    if (!student) {
      return res.status(404).json({ message: "Student not found" });
    }
    if (student.role !== "student") {
      return res.status(400).json({ message: "Only student passwords can be reset" });
    }

    const temporaryPassword = generateTemporaryPassword();
    const hashedPassword = await bcrypt.hash(temporaryPassword, 10);

    await User.updateOne(
      { _id: student._id, role: "student" },
      {
        $set: { password: hashedPassword, mustChangePassword: true },
        $inc: { tokenVersion: 1 },
      }
    );

    auditLog(req, "student.password.reset", student._id);
    res.set("Cache-Control", "no-store");
    res.json({
      temporaryPassword,
      student: {
        _id: String(student._id),
        studentId: student.studentId || null,
        name: student.name,
        phone: student.phone,
      },
    });
  } catch (error) {
    console.error("Reset student password error:", error);
    res.status(500).json({ message: "Something went wrong" });
  }
};

const getStudentUsage = async (studentId) => {
  const attempts = await Attempt.find({ student: studentId }).select("photos");
  let photos = 0;
  for (const attempt of attempts) {
    if (Array.isArray(attempt.photos)) photos += attempt.photos.length;
  }
  const enrollments = await Enrollment.countDocuments({ student: studentId });
  return { attempts: attempts.length, photos, enrollments };
};

// Admin: usage snapshot before deleting a student
const getStudentUsageController = async (req, res) => {
  try {
    const { id } = req.params;
    if (!isObjectId(id)) {
      return res.status(404).json({ message: "Student not found" });
    }

    const student = await User.findOne({ _id: id, role: "student" }).select("photo");
    if (!student) {
      return res.status(404).json({ message: "Student not found" });
    }

    const usage = await getStudentUsage(student._id);
    res.json({ ...usage, hasProfilePhoto: Boolean(student.photo) });
  } catch (error) {
    console.error("Get student usage error:", error);
    res.status(500).json({ message: "Something went wrong" });
  }
};

// Admin: delete a student and all dependent documents (never admins)
const deleteStudent = async (req, res) => {
  try {
    const { id } = req.params;
    if (!isObjectId(id)) {
      return res.status(404).json({ message: "Student not found" });
    }

    const student = await User.findById(id);
    if (!student) {
      return res.status(404).json({ message: "Student not found" });
    }
    if (student.role !== "student") {
      return res.status(400).json({ message: "Only student accounts can be deleted" });
    }

    const attempts = await Attempt.find({ student: student._id }).select("photos");
    const publicIds = [];
    let photos = 0;
    for (const attempt of attempts) {
      for (const photo of attempt.photos || []) {
        photos += 1;
        if (photo && photo.publicId) publicIds.push(photo.publicId);
      }
    }

    // Best effort: Cloudinary failures must not block the database deletion
    const cloudinaryResult = await destroyManyByPublicIds(publicIds);
    let deleted = cloudinaryResult.deleted;
    let failed = cloudinaryResult.failed;

    if (typeof student.photo === "string" && student.photo.trim() && publicIdFromUrl(student.photo)) {
      const profileResult = await destroyByUrl(student.photo);
      if (profileResult && profileResult.result === "ok") deleted += 1;
      else failed += 1;
    }

    const enrollments = await Enrollment.countDocuments({ student: student._id });
    await Attempt.deleteMany({ student: student._id });
    await Attempt.updateMany({ markedBy: student._id }, { $unset: { markedBy: "" } });
    await Enrollment.deleteMany({ student: student._id });
    await student.deleteOne();

    auditLog(req, "student.delete", student._id, {
      attempts: attempts.length,
      photos,
      enrollments,
    });

    res.json({
      message: "Student deleted",
      deleted: { attempts: attempts.length, photos, enrollments },
      cloudinary: { deleted, failed },
    });
  } catch (error) {
    console.error("Delete student error:", error);
    res.status(500).json({ message: "Something went wrong" });
  }
};

module.exports = {
  listStudents,
  setStudentBlocked,
  deleteStudentPhoto,
  resetStudentPassword,
  getStudentUsage: getStudentUsageController,
  deleteStudent,
};
