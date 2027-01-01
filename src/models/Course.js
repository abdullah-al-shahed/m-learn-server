const mongoose = require("mongoose");

const courseSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, "Title is required"],
      trim: true,
      maxlength: 150,
    },
    subject: {
      type: String,
      required: [true, "Subject is required"],
      trim: true,
    },
    level: {
      type: String,
      trim: true,
      default: "",
    },
    fee: {
      type: Number,
      min: 0,
      default: 0,
    },
    description: {
      type: String,
      trim: true,
      default: "",
    },
    image: {
      type: String,
      default: "",
    },
    coverUrl: {
      type: String,
      trim: true,
      default: "",
      maxlength: 500,
      validate: {
        validator(value) {
          if (value === "" || value === undefined || value === null) return true;
          try {
            const parsed = new URL(value);
            return parsed.protocol === "http:" || parsed.protocol === "https:";
          } catch {
            return false;
          }
        },
        message: "coverUrl must be a valid http(s) URL",
      },
    },
    status: {
      type: String,
      enum: ["active", "closed"],
      default: "active",
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Course", courseSchema);