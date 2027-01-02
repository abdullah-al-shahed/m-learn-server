const mongoose = require("mongoose");

const photoSchema = new mongoose.Schema(
  {
    url: { type: String, required: true },
    publicId: { type: String, required: true },
    width: { type: Number },
    height: { type: Number },
    bytes: { type: Number },
    addedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const attemptSchema = new mongoose.Schema(
  {
    student: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    exam: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Exam",
      required: true,
    },
    // The shuffled order of question IDs, fixed for this attempt
    questionOrder: [
      { type: mongoose.Schema.Types.ObjectId, ref: "Question" },
    ],
    // questionId -> answer
    answers: {
      type: Map,
      of: String,
      default: {},
    },
    photos: {
      type: [photoSchema],
      default: [],
    },
    status: {
      type: String,
      enum: ["in_progress", "submitted"],
      default: "in_progress",
    },
    startedAt: { type: Date, required: true },
    endsAt: { type: Date, required: true },
    submittedAt: { type: Date },
    score: { type: Number, default: 0 },
    autoScore: { type: Number, default: 0 }, // marks from mcq + truefalse
    // questionId -> marks given by the teacher for short answers
    shortMarks: { type: Map, of: Number, default: {} },
    totalMarks: { type: Number, default: 0 },
    needsReview: { type: Boolean, default: false }, // short answers waiting for the teacher
    teacherComment: { type: String, trim: true, default: "", maxlength: 1000 },
    markedAt: { type: Date },
    markedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true }
);

attemptSchema.index({ student: 1, status: 1, submittedAt: -1 });
attemptSchema.index({ exam: 1, status: 1, score: -1 });
attemptSchema.index({ status: 1, needsReview: 1 });
attemptSchema.index({ status: 1, endsAt: 1 });
attemptSchema.index({ student: 1, status: 1, endsAt: 1 });
attemptSchema.index({ exam: 1, status: 1, endsAt: 1 });

// A student can have only one in-progress attempt per exam
attemptSchema.index(
  { student: 1, exam: 1 },
  { unique: true, partialFilterExpression: { status: "in_progress" } }
);

module.exports = mongoose.model("Attempt", attemptSchema);
