const mongoose = require("mongoose");
const Exam = require("../models/Exam");
const Question = require("../models/Question");
const Attempt = require("../models/Attempt");
const { isObjectId, toFiniteNumber } = require("../utils/validators");

const LOCKED_CREATE_DELETE_MESSAGE =
  "This exam already has student attempts, questions cannot be added or removed";
const LOCKED_UPDATE_MESSAGE =
  "This exam already has student attempts, correct answer, marks and the number of options cannot be changed";

const lockedResponse = (res, message) =>
  res.status(409).json({ message, code: "EXAM_LOCKED" });

// Recalculates the exam's totalMarks from its questions
const recalcTotalMarks = async (examId) => {
  const result = await Question.aggregate([
    { $match: { exam: new mongoose.Types.ObjectId(examId) } },
    { $group: { _id: null, total: { $sum: "$marks" } } },
  ]);
  const total = result.length ? result[0].total : 0;
  await Exam.findByIdAndUpdate(examId, { totalMarks: total });
};

// Checks type-specific rules and returns cleaned values or { error }
const normalize = ({ type, options, correctAnswer }) => {
  if (type === "mcq") {
    if (!Array.isArray(options) || options.length < 2 || options.length > 6) {
      return { error: "MCQ needs 2 to 6 options" };
    }
    const cleaned = options.map((o) => String(o).trim());
    if (cleaned.some((o) => !o)) {
      return { error: "Options cannot be empty" };
    }
    if (cleaned.some((o) => o.length > 500)) {
      return { error: "Each option must be at most 500 characters" };
    }
    const index = Number(correctAnswer);
    if (!Number.isInteger(index) || index < 0 || index >= cleaned.length) {
      return {
        error:
          "correctAnswer must be the index of the correct option, starting from 0",
      };
    }
    return { options: cleaned, correctAnswer: String(index) };
  }

  if (type === "truefalse") {
    const value = String(correctAnswer).toLowerCase();
    if (!["true", "false"].includes(value)) {
      return { error: 'correctAnswer must be "true" or "false"' };
    }
    return { options: [], correctAnswer: value };
  }

  if (type === "short") {
    const answer = correctAnswer ? String(correctAnswer).trim() : "";
    if (answer.length > 200) {
      return { error: "correctAnswer must be at most 200 characters" };
    }
    return {
      options: [],
      correctAnswer: answer,
    };
  }

  return { error: "Type must be mcq, truefalse or short" };
};

const findExam = async (examId) => {
  if (!isObjectId(examId)) return null;
  return Exam.findById(examId);
};

const ensureMcqExam = (exam, res) => {
  if (exam.kind === "written") {
    res.status(400).json({ message: "Written exams do not have questions" });
    return false;
  }
  return true;
};

// Admin: add a question to an exam
const createQuestion = async (req, res) => {
  try {
    const exam = await findExam(req.params.examId);
    if (!exam) {
      return res.status(404).json({ message: "Exam not found" });
    }
    if (!ensureMcqExam(exam, res)) return;
    if (await Attempt.exists({ exam: exam._id })) {
      return lockedResponse(res, LOCKED_CREATE_DELETE_MESSAGE);
    }

    const { text, type, options, correctAnswer, marks } = req.body || {};
    if (!text || !type) {
      return res.status(400).json({ message: "Text and type are required" });
    }
    if (typeof text !== "string" || text.trim().length > 2000) {
      return res.status(400).json({ message: "Question text must be at most 2000 characters" });
    }

    let questionMarks;
    if (marks !== undefined) {
      const parsed = toFiniteNumber(marks);
      if (parsed === null || parsed <= 0 || parsed > 1000) {
        return res.status(400).json({ message: "marks must be greater than 0 and at most 1000" });
      }
      questionMarks = parsed;
    }

    const cleaned = normalize({ type, options, correctAnswer });
    if (cleaned.error) {
      return res.status(400).json({ message: cleaned.error });
    }

    const question = await Question.create({
      exam: exam._id,
      text,
      type,
      options: cleaned.options,
      correctAnswer: cleaned.correctAnswer,
      marks: questionMarks,
    });

    await recalcTotalMarks(exam._id);
    res.status(201).json({ message: "Question added", question });
  } catch (error) {
    if (error.name === "ValidationError") {
      return res.status(400).json({ message: error.message });
    }
    console.error("Create question error:", error);
    res.status(500).json({ message: "Something went wrong" });
  }
};

// Admin: list all questions of an exam (with correct answers)
const getExamQuestions = async (req, res) => {
  try {
    const exam = await findExam(req.params.examId);
    if (!exam) {
      return res.status(404).json({ message: "Exam not found" });
    }
    if (!ensureMcqExam(exam, res)) return;

    const questions = await Question.find({ exam: exam._id }).sort({
      createdAt: 1,
    });
    res.json({ count: questions.length, totalMarks: exam.totalMarks, questions });
  } catch (error) {
    console.error("Get questions error:", error);
    res.status(500).json({ message: "Something went wrong" });
  }
};

// Admin: edit a question
const updateQuestion = async (req, res) => {
  try {
    const { examId, id } = req.params;
    if (!isObjectId(examId) || !isObjectId(id)) {
      return res.status(404).json({ message: "Question not found" });
    }

    const exam = await findExam(examId);
    if (!exam) {
      return res.status(404).json({ message: "Exam not found" });
    }
    if (!ensureMcqExam(exam, res)) return;

    const question = await Question.findOne({ _id: id, exam: examId });
    if (!question) {
      return res.status(404).json({ message: "Question not found" });
    }

    const body = req.body || {};

    if (await Attempt.exists({ exam: exam._id })) {
      const effectiveType = body.type ?? question.type;
      const optionsCountChanged =
        body.options !== undefined &&
        (!Array.isArray(body.options) ||
          body.options.length !== (question.options || []).length);
      const correctChanged =
        body.correctAnswer !== undefined &&
        String(
          effectiveType === "truefalse"
            ? String(body.correctAnswer).toLowerCase()
            : effectiveType === "short"
              ? String(body.correctAnswer).trim()
              : body.correctAnswer
        ) !== String(question.correctAnswer);
      const marksChanged =
        body.marks !== undefined && Number(body.marks) !== Number(question.marks);
      const typeChanged =
        body.type !== undefined && body.type !== question.type;

      if (
        optionsCountChanged ||
        correctChanged ||
        marksChanged ||
        typeChanged
      ) {
        return lockedResponse(res, LOCKED_UPDATE_MESSAGE);
      }
    }

    const cleaned = normalize({
      type: body.type ?? question.type,
      options: body.options ?? question.options,
      correctAnswer: body.correctAnswer ?? question.correctAnswer,
    });
    if (cleaned.error) {
      return res.status(400).json({ message: cleaned.error });
    }

    question.type = body.type ?? question.type;
    question.options = cleaned.options;
    question.correctAnswer = cleaned.correctAnswer;
    if (body.text !== undefined) {
      if (typeof body.text !== "string" || body.text.trim().length > 2000) {
        return res.status(400).json({ message: "Question text must be at most 2000 characters" });
      }
      question.text = body.text;
    }
    if (body.marks !== undefined) {
      const parsed = toFiniteNumber(body.marks);
      if (parsed === null || parsed <= 0 || parsed > 1000) {
        return res.status(400).json({ message: "marks must be greater than 0 and at most 1000" });
      }
      question.marks = parsed;
    }

    await question.save();
    await recalcTotalMarks(examId);

    res.json({ message: "Question updated", question });
  } catch (error) {
    if (error.name === "ValidationError") {
      return res.status(400).json({ message: error.message });
    }
    console.error("Update question error:", error);
    res.status(500).json({ message: "Something went wrong" });
  }
};

// Admin: delete a question
const deleteQuestion = async (req, res) => {
  try {
    const { examId, id } = req.params;
    if (!isObjectId(examId) || !isObjectId(id)) {
      return res.status(404).json({ message: "Question not found" });
    }

    const exam = await findExam(examId);
    if (!exam) {
      return res.status(404).json({ message: "Exam not found" });
    }
    if (!ensureMcqExam(exam, res)) return;
    if (await Attempt.exists({ exam: exam._id })) {
      return lockedResponse(res, LOCKED_CREATE_DELETE_MESSAGE);
    }

    const question = await Question.findOneAndDelete({ _id: id, exam: examId });
    if (!question) {
      return res.status(404).json({ message: "Question not found" });
    }

    await recalcTotalMarks(examId);
    res.json({ message: "Question deleted" });
  } catch (error) {
    console.error("Delete question error:", error);
    res.status(500).json({ message: "Something went wrong" });
  }
};

module.exports = {
  createQuestion,
  getExamQuestions,
  updateQuestion,
  deleteQuestion,
};


