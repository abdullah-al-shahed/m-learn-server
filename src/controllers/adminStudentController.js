const mongoose = require("mongoose");
const User = require("../models/User");
const { destroyByUrl } = require("../config/cloudinary");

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

    const search = String(req.query.search || "").trim();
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
    if (!mongoose.isValidObjectId(id)) {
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
      { new: true, runValidators: true }
    );
    if (!updated) {
      return res.status(404).json({ message: "Student not found" });
    }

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
    if (!mongoose.isValidObjectId(id)) {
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

    res.json({ message: "Photo removed" });
  } catch (error) {
    console.error("Delete student photo error:", error);
    res.status(500).json({ message: "Something went wrong" });
  }
};

module.exports = { listStudents, setStudentBlocked, deleteStudentPhoto };