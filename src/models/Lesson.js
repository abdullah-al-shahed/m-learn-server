const mongoose = require("mongoose");
const { isHttpUrl } = require("../utils/validators");

const isOptionalHttpUrl = (value) =>
  value === "" || value === undefined || value === null || isHttpUrl(value);

const lessonSchema = new mongoose.Schema(
  {
    course: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Course",
      required: true,
      index: true,
    },
    title: {
      type: String,
      required: [true, "Title is required"],
      trim: true,
      maxlength: 150,
    },
    youtubeId: {
      type: String,
      required: [true, "YouTube video is required"],
    },
    order: {
      type: Number,
      default: 1,
      min: 0,
      max: 10000,
    },
    pdfLink: {
      type: String,
      trim: true,
      default: "",
      maxlength: 500,
      validate: {
        validator: isOptionalHttpUrl,
        message: "pdfLink must be a valid http(s) URL",
      },
    },
  },
  { timestamps: true }
);

lessonSchema.index({ course: 1, order: 1 });

module.exports = mongoose.model("Lesson", lessonSchema);