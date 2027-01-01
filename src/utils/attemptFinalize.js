const Attempt = require("../models/Attempt");
const Exam = require("../models/Exam");
const Question = require("../models/Question");

const GRACE_MS = 10 * 1000; // extra time allowed for slow networks

// Marks mcq and truefalse answers against the correct answers
const gradeAttempt = async (attempt) => {
  const questions = await Question.find({ _id: { $in: attempt.questionOrder } });

  let autoScore = 0;
  let totalMarks = 0;
  let needsReview = false;

  for (const q of questions) {
    totalMarks += q.marks;
    const given = attempt.answers.get(String(q._id));

    if (q.type === "short") {
      if (given) needsReview = true;
      continue;
    }

    if (given !== undefined && String(given).trim().toLowerCase() === q.correctAnswer) {
      autoScore += q.marks;
    }
  }

  return { autoScore, totalMarks, needsReview };
};

// Closes an attempt exactly once, even if called twice at the same time
const finalizeAttempt = async (attempt, submittedAt = new Date()) => {
  const exam = await Exam.findById(attempt.exam).select("kind totalMarks");

  let values;
  if (exam && exam.kind === "written") {
    values = {
      autoScore: 0,
      score: 0,
      totalMarks: typeof exam.totalMarks === "number" ? exam.totalMarks : 0,
      needsReview: true,
    };
  } else {
    const graded = await gradeAttempt(attempt);
    values = { ...graded, score: graded.autoScore };
  }

  const updated = await Attempt.findOneAndUpdate(
    { _id: attempt._id, status: "in_progress" },
    {
      $set: {
        status: "submitted",
        submittedAt,
        ...values,
      },
    },
    { new: true }
  );

  return updated || (await Attempt.findById(attempt._id));
};

// Finalizes an in-progress attempt whose deadline has passed
const finalizeIfExpired = async (attempt, now = new Date()) => {
  if (!attempt || attempt.status !== "in_progress") return attempt;
  if (now.getTime() <= attempt.endsAt.getTime() + GRACE_MS) return attempt;
  return finalizeAttempt(attempt, attempt.endsAt);
};

// Submits expired in-progress attempts for one student (lazy backstop)
const finalizeExpiredForStudent = async (studentId, now = new Date()) => {
  const expired = await Attempt.find({
    student: studentId,
    status: "in_progress",
    endsAt: { $lt: new Date(now.getTime() - GRACE_MS) },
  }).limit(200);

  for (const attempt of expired) {
    await finalizeAttempt(attempt, attempt.endsAt);
  }

  return expired.length;
};

// Submits expired in-progress attempts for one exam (lazy backstop)
const finalizeExpiredForExam = async (examId, now = new Date()) => {
  const expired = await Attempt.find({
    exam: examId,
    status: "in_progress",
    endsAt: { $lt: new Date(now.getTime() - GRACE_MS) },
  }).limit(200);

  for (const attempt of expired) {
    await finalizeAttempt(attempt, attempt.endsAt);
  }

  return expired.length;
};

// Submits every attempt whose time ran out (global backstop)
const finalizeExpiredAttempts = async (now = new Date()) => {
  const expired = await Attempt.find({
    status: "in_progress",
    endsAt: { $lt: new Date(now.getTime() - GRACE_MS) },
  }).limit(200);

  for (const attempt of expired) {
    await finalizeAttempt(attempt, attempt.endsAt);
  }

  return expired.length;
};

module.exports = {
  GRACE_MS,
  gradeAttempt,
  finalizeAttempt,
  finalizeIfExpired,
  finalizeExpiredForStudent,
  finalizeExpiredForExam,
  finalizeExpiredAttempts,
};
