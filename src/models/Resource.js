const mongoose = require("mongoose");

const validateUrl = (value) => {
  try {
    const parsed = new URL(String(value || "").trim());
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch (error) {
    return false;
  }
};

const resourceSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, "Title is required"],
      trim: true,
      minlength: [2, "Title must be at least 2 characters"],
      maxlength: [120, "Title must be at most 120 characters"],
    },
    description: {
      type: String,
      trim: true,
      maxlength: [300, "Description must be at most 300 characters"],
      default: "",
    },
    category: {
      type: String,
      required: [true, "Category is required"],
      enum: ["book", "question_paper", "note", "other"],
    },
    subject: {
      type: String,
      trim: true,
      maxlength: [60, "Subject must be at most 60 characters"],
      default: "",
    },
    url: {
      type: String,
      required: [true, "URL is required"],
      trim: true,
      validate: {
        validator: validateUrl,
        message: "URL must be a valid http(s) link",
      },
    },
    isPublished: {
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

resourceSchema.index({ isPublished: 1, createdAt: -1 });

module.exports = mongoose.model("Resource", resourceSchema);
