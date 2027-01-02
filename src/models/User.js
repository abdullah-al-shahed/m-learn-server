const mongoose = require("mongoose");

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Name is required"],
      trim: true,
      maxlength: 100,
    },
    email: {
      type: String,
      required: [true, "Email is required"],
      unique: true,
      lowercase: true,
      trim: true,
    },
    phone: {
      type: String,
      required: [true, "Phone is required"],
      unique: true,
      trim: true,
    },
    guardianPhone: {
      type: String,
      trim: true,
      default: "",
    },
    password: {
      type: String,
      required: [true, "Password is required"],
      minlength: 6,
      select: false,
    },
    role: {
      type: String,
      enum: ["student", "admin"],
      default: "student",
    },
    photo: {
      type: String,
      default: "",
    },
    avatar: {
      type: String,
      default: "",
    },
    studentId: {
      type: String,
      unique: true,
      sparse: true, // admins have no student ID, so empty values are allowed
      trim: true,
    },
    isBlocked: {
      type: Boolean,
      default: false,
    },
    blockedReason: {
      type: String,
      trim: true,
      maxlength: 200,
    },
    blockedAt: {
      type: Date,
    },
    mustChangePassword: {
      type: Boolean,
      default: false,
    },
    tokenVersion: {
      type: Number,
      default: 0,
    },
    lastActiveAt: {
      type: Date,
    },
  },
  { timestamps: true },
);

// Keeps the admin student list (sorted by lastActiveAt descending) fast
userSchema.index({ lastActiveAt: -1 });
userSchema.index({ role: 1, isBlocked: 1, lastActiveAt: -1 });

module.exports = mongoose.model("User", userSchema);
