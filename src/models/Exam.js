const mongoose = require("mongoose");
const { isHttpUrl } = require("../utils/validators");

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
      max: 1440,
    },
    totalMarks: {
      type: Number,
      default: 0,
      min: 0,
      max: 10000,
    },
    passMarks: {
      type: Number,
      min: 0,
      default: 0,
    },
    attemptLimit: {
      type: Number,
      min: 1,
      max: 20,
      default: 1,
    },
    isPublished: {
      type: Boolean,
      default: false,
    },
  },
  { timestamps: true }
);

examSchema.index({ isPublished: 1, startAt: 1 });
examSchema.index({ course: 1 });

module.exports = mongoose.model("Exam", examSchema);
