const mongoose = require("mongoose");

const noticeSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, "Title is required"],
      trim: true,
      maxlength: 150,
    },
    body: {
      type: String,
      trim: true,
      maxlength: 2000,
      default: "",
    },
    isImportant: {
      type: Boolean,
      default: false,
    },
    isVisible: {
      type: Boolean,
      default: true,
    },
    isSample: {
      type: Boolean,
      default: false,
    },
  },
  { timestamps: true }
);

noticeSchema.index({ isVisible: 1, isImportant: -1, createdAt: -1 });

module.exports = mongoose.model("Notice", noticeSchema);
