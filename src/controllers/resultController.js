const mongoose = require("mongoose");
const Exam = require("../models/Exam");
const Question = require("../models/Question");
const Attempt = require("../models/Attempt");
const {
  finalizeIfExpired,
  finalizeExpiredForStudent,
  finalizeExpiredForExam,
} = require("../utils/attemptFinalize");
const { isObjectId } = require("../utils/validators");

// null while short answers are still waiting for the teacher
const passedOf = (score, passMarks, needsReview) =>
  needsReview ? null : score >= passMarks;

const toStudentPhoto = (photo) => ({
  url: photo.url,
  width: photo.width,
  height: photo.height,
});

const toReviewPhoto = (photo) => ({
  url: photo.url,
  publicId: photo.publicId,
  width: photo.width,
  height: photo.height,
  bytes: photo.bytes,
  addedAt: photo.addedAt,
});

// Detailed result of one attempt
const buildResult = async (attempt, showCorrect) => {
  const exam = await Exam.findById(attempt.exam).select("title passMarks endAt");
  if (!exam) return null;
  const questions = await Question.find({ _id: { $in: attempt.questionOrder } });
  const byId = new Map(questions.map((q) => [String(q._id), q]));

  const items = attempt.questionOrder
    .map((id) => byId.get(String(id)))
    .filter(Boolean)
    .map((q) => {
      const id = String(q._id);
      const yourAnswer = attempt.answers.get(id) ?? "";

      let marksObtained;
      if (q.type === "short") {
        // null means: answered, waiting for the teacher
        marksObtained = attempt.shortMarks.has(id)
          ? attempt.shortMarks.get(id)
          : yourAnswer
          ? null
          : 0;
      } else {
        const expected = String(q.correctAnswer ?? "").trim().toLowerCase();
        const isCorrect = String(yourAnswer).trim().toLowerCase() === expected;
        marksObtained = isCorrect ? q.marks : 0;
      }

      return {
        questionId: q._id,
        text: q.text,
        type: q.type,
        options: q.options,
        marks: q.marks,
        yourAnswer,
        marksObtained,
        correctAnswer: showCorrect ? q.correctAnswer : undefined,
      };
    });

  return {
    attemptId: attempt._id,
    exam: { _id: exam._id, title: exam.title, passMarks: exam.passMarks },
    submittedAt: attempt.submittedAt,
    score: attempt.score,
    totalMarks: attempt.totalMarks,
    needsReview: attempt.needsReview,
    passed: passedOf(attempt.score, exam.passMarks, attempt.needsReview),
    correctAnswersVisible: showCorrect,
    questions: items,
  };
};

const buildWrittenResult = async (attempt) => {
  const exam = await Exam.findById(attempt.exam).select("title passMarks totalMarks kind");
  if (!exam) return null;
  const marked = !attempt.needsReview;

  return {
    attemptId: attempt._id,
    kind: "written",
    exam: {
      _id: exam._id,
      title: exam.title,
      passMarks: exam.passMarks,
      kind: exam.kind,
    },
    submittedAt: attempt.submittedAt,
    score: marked ? attempt.score : null,
    totalMarks: attempt.totalMarks,
    teacherComment: marked ? attempt.teacherComment || "" : null,
    needsReview: attempt.needsReview,
    markedAt: attempt.markedAt || null,
    passed: marked ? passedOf(attempt.score, exam.passMarks, false) : null,
    photos: (attempt.photos || []).map(toStudentPhoto),
  };
};

// Student: list my submitted attempts
const getMyAttempts = async (req, res) => {
  try {
    await finalizeExpiredForStudent(req.user._id);

    const attempts = await Attempt.find({
      student: req.user._id,
      status: "submitted",
    })
      .populate("exam", "title passMarks kind")
      .sort({ submittedAt: -1 })
      .limit(1000)
      .select("exam score totalMarks needsReview submittedAt");

    const results = attempts.map((a) => ({
      attemptId: a._id,
      exam: a.exam,
      kind: a.exam && a.exam.kind ? a.exam.kind : "mcq",
      score: a.score,
      totalMarks: a.totalMarks,
      needsReview: a.needsReview,
      passed: a.exam ? passedOf(a.score, a.exam.passMarks, a.needsReview) : null,
      submittedAt: a.submittedAt,
    }));

    res.json({ count: results.length, results });
  } catch (error) {
    console.error("Get my attempts error:", error);
    res.status(500).json({ message: "Something went wrong" });
  }
};

// Student: detailed result (correct answers only after the exam closes)
const getMyResult = async (req, res) => {
  try {
    const { attemptId } = req.params;
    if (!isObjectId(attemptId)) {
      return res.status(404).json({ message: "Attempt not found" });
    }

    let attempt = await Attempt.findOne({
      _id: attemptId,
      student: req.user._id,
    });
    if (!attempt) {
      return res.status(404).json({ message: "Attempt not found" });
    }

    attempt = await finalizeIfExpired(attempt);

    if (attempt.status !== "submitted") {
      return res.status(400).json({ message: "Submit the attempt first" });
    }

    const exam = await Exam.findById(attempt.exam).select("endAt kind");
    if (!exam) {
      return res.status(404).json({ message: "Exam not found" });
    }
    if (exam.kind === "written") {
      const written = await buildWrittenResult(attempt);
      if (!written) return res.status(404).json({ message: "Exam not found" });
      return res.json(written);
    }

    const showCorrect = new Date() >= exam.endAt;
    const result = await buildResult(attempt, showCorrect);
    if (!result) return res.status(404).json({ message: "Exam not found" });
    res.json(result);
  } catch (error) {
    console.error("Get result error:", error);
    res.status(500).json({ message: "Something went wrong" });
  }
};

// Admin: all submitted attempts of an exam, ?needsReview=true to filter
const getExamAttempts = async (req, res) => {
  try {
    const { examId } = req.params;
    if (!isObjectId(examId)) {
      return res.status(404).json({ message: "Exam not found" });
    }

    const exam = await Exam.findById(examId).select("title passMarks totalMarks kind");
    if (!exam) {
      return res.status(404).json({ message: "Exam not found" });
    }

    await finalizeExpiredForExam(exam._id);

    const filter = { exam: exam._id, status: "submitted" };
    if (req.query.needsReview === "true") filter.needsReview = true;

    const attempts = await Attempt.find(filter)
      .populate("student", "name phone email studentId")
      .sort({ score: -1 })
      .limit(1000)
      .select("student score totalMarks needsReview submittedAt photos");

    const results = attempts.map((a) => ({
      attemptId: a._id,
      student: a.student,
      kind: exam.kind || "mcq",
      photoCount: Array.isArray(a.photos) ? a.photos.length : 0,
      score: a.score,
      totalMarks: a.totalMarks,
      needsReview: a.needsReview,
      passed: passedOf(a.score, exam.passMarks, a.needsReview),
      submittedAt: a.submittedAt,
    }));

    res.json({ exam, count: results.length, results });
  } catch (error) {
    console.error("Get exam attempts error:", error);
    res.status(500).json({ message: "Something went wrong" });
  }
};

// Admin: one student's answer sheet with correct answers
const reviewAttempt = async (req, res) => {
  try {
    const { attemptId } = req.params;
    if (!isObjectId(attemptId)) {
      return res.status(404).json({ message: "Attempt not found" });
    }

    let attempt = await Attempt.findById(attemptId).populate(
      "student",
      "name phone email studentId"
    );
    if (!attempt) {
      return res.status(404).json({ message: "Attempt not found" });
    }

    attempt = await finalizeIfExpired(attempt);

    if (attempt.status !== "submitted") {
      return res.status(400).json({ message: "Attempt is not submitted yet" });
    }

    const exam = await Exam.findById(attempt.exam).select("title kind questionPaperUrl totalMarks passMarks endAt");
    if (!exam) {
      return res.status(404).json({ message: "Exam not found" });
    }
    if (exam.kind === "written") {
      return res.json({
        attemptId: attempt._id,
        kind: "written",
        exam: {
          _id: exam._id,
          title: exam.title,
          kind: exam.kind,
          questionPaperUrl: exam.questionPaperUrl,
          totalMarks: exam.totalMarks,
          passMarks: exam.passMarks,
        },
        student: attempt.student,
        photos: (attempt.photos || []).map(toReviewPhoto),
        score: attempt.score,
        totalMarks: attempt.totalMarks,
        teacherComment: attempt.teacherComment || "",
        needsReview: attempt.needsReview,
        markedAt: attempt.markedAt || null,
        submittedAt: attempt.submittedAt,
      });
    }

    const result = await buildResult(attempt, true);
    if (!result) return res.status(404).json({ message: "Exam not found" });
    res.json({ student: attempt.student, ...result });
  } catch (error) {
    console.error("Review attempt error:", error);
    res.status(500).json({ message: "Something went wrong" });
  }
};

// Admin: give marks for short answers, e.g. { "marks": { "QUESTION_ID": 4 } }
const setShortMarks = async (req, res) => {
  try {
    const { attemptId } = req.params;
    if (!isObjectId(attemptId)) {
      return res.status(404).json({ message: "Attempt not found" });
    }

    let attempt = await Attempt.findById(attemptId);
    if (!attempt) {
      return res.status(404).json({ message: "Attempt not found" });
    }

    attempt = await finalizeIfExpired(attempt);

    if (attempt.status !== "submitted") {
      return res.status(400).json({ message: "Attempt is not submitted yet" });
    }

    const incoming = req.body && req.body.marks;
    if (!incoming || typeof incoming !== "object" || Array.isArray(incoming)) {
      return res.status(400).json({ message: "marks must be an object" });
    }

    const shortQuestions = await Question.find({
      _id: { $in: attempt.questionOrder },
      type: "short",
    });
    const byId = new Map(shortQuestions.map((q) => [String(q._id), q]));

    const set = {};
    for (const [questionId, value] of Object.entries(incoming)) {
      const question = byId.get(questionId);
      if (!question) {
        return res
          .status(400)
          .json({ message: `Not a short question of this attempt: ${questionId}` });
      }
      const number = Number(value);
      if (!Number.isFinite(number) || number < 0 || number > question.marks) {
        return res.status(400).json({
          message: `Marks must be between 0 and ${question.marks}`,
        });
      }
      set[`shortMarks.${questionId}`] = number;
    }

    if (Object.keys(set).length === 0) {
      return res.status(400).json({ message: "No marks provided" });
    }

    await Attempt.updateOne({ _id: attempt._id }, { $set: set });

    // Recalculate the total and whether anything is still waiting
    const fresh = await Attempt.findById(attempt._id);
    let shortTotal = 0;
    for (const value of fresh.shortMarks.values()) shortTotal += value;

    let needsReview = false;
    for (const q of shortQuestions) {
      const id = String(q._id);
      if (fresh.answers.get(id) && !fresh.shortMarks.has(id)) needsReview = true;
    }

    const score = fresh.autoScore + shortTotal;
    await Attempt.updateOne({ _id: fresh._id }, { $set: { score, needsReview } });

    res.json({ message: "Marks saved", score, totalMarks: fresh.totalMarks, needsReview });
  } catch (error) {
    console.error("Set short marks error:", error);
    res.status(500).json({ message: "Something went wrong" });
  }
};

// Admin: give total marks and comment for a written exam attempt
const setWrittenMarks = async (req, res) => {
  try {
    const { attemptId } = req.params;
    if (!isObjectId(attemptId)) {
      return res.status(404).json({ message: "Attempt not found" });
    }

    let attempt = await Attempt.findById(attemptId);
    if (!attempt) {
      return res.status(404).json({ message: "Attempt not found" });
    }

    attempt = await finalizeIfExpired(attempt);

    if (attempt.status !== "submitted") {
      return res.status(400).json({ message: "Attempt is not submitted yet" });
    }

    const exam = await Exam.findById(attempt.exam).select("kind totalMarks");
    if (!exam || exam.kind !== "written") {
      return res.status(400).json({ message: "This attempt is not a written exam" });
    }

    const { score, comment } = req.body || {};
    if (typeof score !== "number" || !Number.isFinite(score)) {
      return res.status(400).json({ message: "score must be a number" });
    }
    if (score < 0 || score > exam.totalMarks) {
      return res.status(400).json({ message: `score must be between 0 and ${exam.totalMarks}` });
    }
    if (Math.round(score * 100) / 100 !== score) {
      return res.status(400).json({ message: "score must have at most 2 decimal places" });
    }
    const roundedScore = score;

    if (comment !== undefined && typeof comment !== "string") {
      return res.status(400).json({ message: "comment must be a string" });
    }
    const teacherComment = typeof comment === "string" ? comment.trim() : attempt.teacherComment || "";
    if (teacherComment.length > 1000) {
      return res.status(400).json({ message: "comment must be at most 1000 characters" });
    }

    const markedAt = new Date();
    await Attempt.updateOne(
      { _id: attempt._id },
      {
        $set: {
          score: roundedScore,
          teacherComment,
          needsReview: false,
          markedAt,
          markedBy: req.user._id,
        },
      }
    );

    res.json({
      message: "Marks saved",
      score: roundedScore,
      totalMarks: attempt.totalMarks,
      needsReview: false,
      teacherComment,
      markedAt,
    });
  } catch (error) {
    console.error("Set written marks error:", error);
    res.status(500).json({ message: "Something went wrong" });
  }
};

module.exports = {
  getMyAttempts,
  getMyResult,
  getExamAttempts,
  reviewAttempt,
  setShortMarks,
  setWrittenMarks,
};
