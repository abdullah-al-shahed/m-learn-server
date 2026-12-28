const mongoose = require("mongoose");

const reviewSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Name is required"],
      trim: true,
      maxlength: 80,
    },
    role: {
      type: String,
      trim: true,
      maxlength: 100,
      default: "",
    },
    text: {
      type: String,
      required: [true, "Review text is required"],
      trim: true,
      maxlength: 600,
    },
    rating: {
      type: Number,
      min: 1,
      max: 5,
      validate: {
        validator: Number.isInteger,
        message: "Rating must be an integer between 1 and 5",
      },
      default: 5,
    },
    type: {
      type: String,
      enum: ["guardian", "student"],
      default: "guardian",
    },
    isVisible: {
      type: Boolean,
      default: true,
    },
    order: {
      type: Number,
      default: 0,
    },
    isSample: {
      type: Boolean,
      default: false,
    },
  },
  { timestamps: true }
);

reviewSchema.index({ isVisible: 1, order: 1 });

module.exports = mongoose.model("Review", reviewSchema);
