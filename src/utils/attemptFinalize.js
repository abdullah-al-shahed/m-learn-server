const Attempt = require("../models/Attempt");
const Exam = require("../models/Exam");
const Question = require("../models/Question");

const GRACE_MS = 10 * 1000; // extra time allowed for slow networks
const INLINE_SWEEP_LIMIT = 25;
const SWEEP_CHUNK_SIZE = 10;

// Marks mcq and truefalse answers against the correct answers
const gradeAttempt = async (attempt, preloadedQuestionsById = null) => {
  let questions;
  if (preloadedQuestionsById) {
    questions = attempt.questionOrder
      .map((id) => preloadedQuestionsById.get(String(id)))
      .filter(Boolean);
  } else {
    questions = await Question.find({ _id: { $in: attempt.questionOrder } });
  }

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

    const expected = String(q.correctAnswer ?? "").trim().toLowerCase();
    if (given !== undefined && String(given).trim().toLowerCase() === expected) {
      autoScore += q.marks;
    }
  }

  return { autoScore, totalMarks, needsReview };
};

// Closes an attempt exactly once, even if called twice at the same time
const finalizeAttempt = async (
  attempt,
  submittedAt = new Date(),
  preloaded = null
) => {
  const exam = preloaded && preloaded.examsById
    ? preloaded.examsById.get(String(attempt.exam)) || null
    : await Exam.findById(attempt.exam).select("kind totalMarks");

  let values;
  if (exam && exam.kind === "written") {
    values = {
      autoScore: 0,
      score: 0,
      totalMarks: typeof exam.totalMarks === "number" ? exam.totalMarks : 0,
      needsReview: true,
    };
  } else {
    const graded = await gradeAttempt(
      attempt,
      preloaded ? preloaded.questionsById : null
    );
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
    { returnDocument: "after" }
  );

  return updated || (await Attempt.findById(attempt._id));
};

// Finalizes an in-progress attempt whose deadline has passed
const finalizeIfExpired = async (attempt, now = new Date()) => {
  if (!attempt || attempt.status !== "in_progress") return attempt;
  if (now.getTime() <= attempt.endsAt.getTime() + GRACE_MS) return attempt;
  return finalizeAttempt(attempt, attempt.endsAt);
};

// Preloads exams and questions once and finalizes attempts in parallel chunks
const finalizeBatch = async (expired) => {
  if (!expired.length) return 0;

  const examIds = Array.from(
    new Set(expired.map((a) => String(a.exam)).filter(Boolean))
  );
  const questionIds = Array.from(
    new Set(
      expired.flatMap((a) =>
        Array.isArray(a.questionOrder) ? a.questionOrder.map(String) : []
      )
    )
  );

  const [exams, questions] = await Promise.all([
    examIds.length
      ? Exam.find({ _id: { $in: examIds } }).select("kind totalMarks")
      : [],
    questionIds.length
      ? Question.find({ _id: { $in: questionIds } })
      : [],
  ]);

  const preloaded = {
    examsById: new Map(exams.map((e) => [String(e._id), e])),
    questionsById: new Map(questions.map((q) => [String(q._id), q])),
  };

  for (let i = 0; i < expired.length; i += SWEEP_CHUNK_SIZE) {
    const chunk = expired.slice(i, i + SWEEP_CHUNK_SIZE);
    await Promise.all(
      chunk.map(async (attempt) => {
        try {
          await finalizeAttempt(attempt, attempt.endsAt, preloaded);
        } catch (error) {
          console.error(
            `Finalize attempt failed (${attempt._id}):`,
            error.message
          );
        }
      })
    );
  }

  return expired.length;
};

// Submits expired in-progress attempts for one student (lazy backstop)
const finalizeExpiredForStudent = async (
  studentId,
  now = new Date(),
  limit = INLINE_SWEEP_LIMIT
) => {
  const expired = await Attempt.find({
    student: studentId,
    status: "in_progress",
    endsAt: { $lt: new Date(now.getTime() - GRACE_MS) },
  }).limit(limit);

  return finalizeBatch(expired);
};

// Submits expired in-progress attempts for one exam (lazy backstop)
const finalizeExpiredForExam = async (
  examId,
  now = new Date(),
  limit = INLINE_SWEEP_LIMIT
) => {
  const expired = await Attempt.find({
    exam: examId,
    status: "in_progress",
    endsAt: { $lt: new Date(now.getTime() - GRACE_MS) },
  }).limit(limit);

  return finalizeBatch(expired);
};

// Submits every attempt whose time ran out (global backstop)
const finalizeExpiredAttempts = async (
  now = new Date(),
  limit = INLINE_SWEEP_LIMIT
) => {
  const expired = await Attempt.find({
    status: "in_progress",
    endsAt: { $lt: new Date(now.getTime() - GRACE_MS) },
  }).limit(limit);

  return finalizeBatch(expired);
};

module.exports = {
  GRACE_MS,
  INLINE_SWEEP_LIMIT,
  gradeAttempt,
  finalizeAttempt,
  finalizeIfExpired,
  finalizeExpiredForStudent,
  finalizeExpiredForExam,
  finalizeExpiredAttempts,
};
