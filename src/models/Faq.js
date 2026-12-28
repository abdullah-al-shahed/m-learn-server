const mongoose = require("mongoose");

const faqSchema = new mongoose.Schema(
  {
    question: {
      type: String,
      required: [true, "Question is required"],
      trim: true,
      maxlength: 200,
    },
    answer: {
      type: String,
      required: [true, "Answer is required"],
      trim: true,
      maxlength: 1500,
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

faqSchema.index({ isVisible: 1, order: 1 });

module.exports = mongoose.model("Faq", faqSchema);
