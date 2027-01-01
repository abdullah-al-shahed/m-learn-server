const mongoose = require("mongoose");

const isHttpUrl = (value) => {
  if (typeof value !== "string" || !value) return false;
  try {
    const parsed = new URL(value);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
};

const examSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, "Title is required"],
      trim: true,
      maxlength: 150,
    },
    kind: {
      type: String,
      enum: ["mcq", "written"],
      default: "mcq",
    },
    course: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Course",
      required: null,
    },
    courseName: {
      type: String,
      trim: true,
      maxlength: 100,
    },
    questionPaperUrl: {
      type: String,
      trim: true,
      default: "",
      validate: {
        validator(value) {
          if (value === "" || value === undefined || value === null) return true;
          return isHttpUrl(value);
        },
        message: "questionPaperUrl must be a valid http(s) URL",
      },
    },
    instructions: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: "",
    },
    maxPhotos: {
      type: Number,
      default: 10,
      min: 1,
      max: 20,
    },
    startAt: {
      type: Date,
      required: [true, "Start time is required"],
    },
    endAt: {
      type: Date,
      required: [true, "End time is required"],
    },
    durationMin: {
      type: Number,
      required: [true, "Duration is required"],
      min: 1,
    },
    totalMarks: {
      type: Number,
      default: 0,
    },
    passMarks: {
      type: Number,
      min: 0,
      default: 0,
    },
    attemptLimit: {
      type: Number,
      min: 1,
      default: 1,
    },
    isPublished: {
      type: Boolean,
      default: false,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Exam", examSchema);
