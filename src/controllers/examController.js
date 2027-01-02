const mongoose = require("mongoose");
const Course = require("../models/Course");
const Exam = require("../models/Exam");
const Attempt = require("../models/Attempt");
const Question = require("../models/Question");
const { destroyManyByPublicIds } = require("../config/cloudinary");
const { isHttpUrl, isObjectId, toFiniteNumber } = require("../utils/validators");
const { auditLog } = require("../utils/auditLog");

// Returns a Date, or null if the value is not a valid date
const toDate = (value) => {
  const date = new Date(value);
  return isNaN(date.getTime()) ? null : date;
};

const parseKind = (value) => {
  if (value === undefined) return "mcq";
  if (value === "mcq" || value === "written") return value;
  return null;
};

// Admin: create an exam (unpublished by default).
// It belongs to a course, or has its own name typed in (courseName).
const createExam = async (req, res) => {
  try {
    const {
      title,
      course,
      courseName,
      startAt,
      endAt,
      durationMin,
      passMarks,
      attemptLimit,
      kind,
      questionPaperUrl,
      instructions,
      maxPhotos,
      totalMarks,
    } = req.body || {};

    if (!title || !startAt || !endAt || !durationMin) {
      return res.status(400).json({
        message: "Title, startAt, endAt and durationMin are required",
      });
    }

    const examKind = parseKind(kind);
    if (!examKind) {
      return res.status(400).json({ message: "Kind must be mcq or written" });
    }

    const label = typeof courseName === "string" ? courseName.trim() : "";
    if (!course && !label) {
      return res.status(400).json({
        message: "Choose a course or type a name for this exam",
      });
    }

    let courseId = null;
    if (course) {
      courseId = String(course);
      if (!isObjectId(courseId) || !(await Course.exists({ _id: courseId }))) {
        return res.status(404).json({ message: "Course not found" });
      }
    }

    const start = toDate(startAt);
    const end = toDate(endAt);
    if (!start || !end) {
      return res.status(400).json({ message: "Invalid date" });
    }
    if (end <= start) {
      return res
        .status(400)
        .json({ message: "End time must be after start time" });
    }

    const duration = toFiniteNumber(durationMin);
    if (duration === null || !Number.isInteger(duration) || duration < 1 || duration > 1440) {
      return res.status(400).json({ message: "durationMin must be an integer between 1 and 1440" });
    }

    let limitValue;
    if (attemptLimit !== undefined) {
      const parsedLimit = toFiniteNumber(attemptLimit);
      if (parsedLimit === null || !Number.isInteger(parsedLimit) || parsedLimit < 1 || parsedLimit > 20) {
        return res.status(400).json({ message: "attemptLimit must be an integer between 1 and 20" });
      }
      limitValue = parsedLimit;
    }

    let passValue;
    if (passMarks !== undefined) {
      const parsedPass = toFiniteNumber(passMarks);
      if (parsedPass === null || parsedPass < 0) {
        return res.status(400).json({ message: "passMarks must be a non-negative number" });
      }
      passValue = parsedPass;
    }

    const payload = {
      title,
      kind: examKind,
      course: courseId,
      // a chosen course wins; the typed name is only used without one
      courseName: courseId ? undefined : label,
      startAt: start,
      endAt: end,
      durationMin: duration,
      passMarks: passValue,
      attemptLimit: limitValue,
    };

    if (examKind === "written") {
      if (typeof questionPaperUrl !== "string" || !isHttpUrl(questionPaperUrl)) {
        return res.status(400).json({
          message: "questionPaperUrl must be a valid http(s) URL",
        });
      }
      const marks = toFiniteNumber(totalMarks);
      if (marks === null || marks <= 0 || marks > 10000) {
        return res.status(400).json({ message: "totalMarks must be greater than 0 and at most 10000" });
      }
      if (passValue !== undefined && passValue > marks) {
        return res.status(400).json({ message: "passMarks must be at most totalMarks" });
      }
      if (instructions !== undefined && typeof instructions !== "string") {
        return res.status(400).json({ message: "instructions must be a string" });
      }
      if (maxPhotos !== undefined) {
        const max = Number(maxPhotos);
        if (!Number.isInteger(max) || max < 1 || max > 20) {
          return res.status(400).json({ message: "maxPhotos must be between 1 and 20" });
        }
        payload.maxPhotos = max;
      }
      payload.questionPaperUrl = questionPaperUrl.trim();
      payload.instructions = typeof instructions === "string" ? instructions.trim() : "";
      payload.totalMarks = marks;
    } else {
      if (questionPaperUrl !== undefined && questionPaperUrl !== "") {
        return res.status(400).json({ message: "questionPaperUrl is only for written exams" });
      }
      if (instructions !== undefined && instructions !== "") {
        return res.status(400).json({ message: "instructions are only for written exams" });
      }
      if (maxPhotos !== undefined) {
        return res.status(400).json({ message: "maxPhotos is only for written exams" });
      }
    }

    const exam = await Exam.create(payload);

    res.status(201).json({ message: "Exam created", exam });
  } catch (error) {
    if (error.name === "ValidationError") {
      return res.status(400).json({ message: error.message });
    }
    console.error("Create exam error:", error);
    res.status(500).json({ message: "Something went wrong" });
  }
};

// Public: schedule of published exams
const getPublicExams = async (req, res) => {
  try {
    const exams = await Exam.find({ isPublished: true })
      .sort({ startAt: 1 })
      .populate("course", "title")
      .select("title kind course courseName startAt endAt durationMin totalMarks maxPhotos");
    res.json({ count: exams.length, exams });
  } catch (error) {
    console.error("Get exams error:", error);
    res.status(500).json({ message: "Something went wrong" });
  }
};

// Admin: all exams including unpublished
const getAllExamsAdmin = async (req, res) => {
  try {
    const exams = await Exam.find()
      .sort({ startAt: -1 })
      .limit(1000)
      .populate("course", "title");

    res.json({ count: exams.length, exams });
  } catch (error) {
    console.error("Get all exams error:", error);
    res.status(500).json({ message: "Something went wrong" });
  }
};

// Admin: update exam details or publish/unpublish
const updateExam = async (req, res) => {
  try {
    const { id } = req.params;
    if (!isObjectId(id)) {
      return res.status(404).json({ message: "Exam not found" });
    }

    const exam = await Exam.findById(id);
    if (!exam) {
      return res.status(404).json({ message: "Exam not found" });
    }

    const body = req.body || {};
    const hasAttempts = Boolean(await Attempt.exists({ exam: exam._id }));

    if (body.kind !== undefined && body.kind !== exam.kind) {
      if (hasAttempts) {
        return res.status(400).json({ message: "Exam kind cannot be changed after attempts exist" });
      }
      if (body.kind !== "mcq" && body.kind !== "written") {
        return res.status(400).json({ message: "Kind must be mcq or written" });
      }
      exam.kind = body.kind;
    }

    if (body.totalMarks !== undefined && hasAttempts) {
      const incomingMarks = toFiniteNumber(body.totalMarks);
      if (incomingMarks === null || incomingMarks !== Number(exam.totalMarks)) {
        return res.status(409).json({
          message: "This exam already has student attempts, total marks cannot be changed",
          code: "EXAM_LOCKED",
        });
      }
    }

    if (body.title !== undefined) exam.title = body.title;
    if (body.isPublished !== undefined) exam.isPublished = body.isPublished;

    if (body.durationMin !== undefined) {
      const duration = toFiniteNumber(body.durationMin);
      if (duration === null || !Number.isInteger(duration) || duration < 1 || duration > 1440) {
        return res.status(400).json({ message: "durationMin must be an integer between 1 and 1440" });
      }
      exam.durationMin = duration;
    }
    if (body.attemptLimit !== undefined) {
      const limitValue = toFiniteNumber(body.attemptLimit);
      if (limitValue === null || !Number.isInteger(limitValue) || limitValue < 1 || limitValue > 20) {
        return res.status(400).json({ message: "attemptLimit must be an integer between 1 and 20" });
      }
      exam.attemptLimit = limitValue;
    }
    if (body.passMarks !== undefined) {
      const passValue = toFiniteNumber(body.passMarks);
      if (passValue === null || passValue < 0) {
        return res.status(400).json({ message: "passMarks must be a non-negative number" });
      }
      exam.passMarks = passValue;
    }

    if (body.startAt !== undefined) {
      const start = toDate(body.startAt);
      if (!start) return res.status(400).json({ message: "Invalid startAt" });
      exam.startAt = start;
    }
    if (body.endAt !== undefined) {
      const end = toDate(body.endAt);
      if (!end) return res.status(400).json({ message: "Invalid endAt" });
      exam.endAt = end;
    }

    if (exam.kind === "written") {
      if (body.questionPaperUrl !== undefined) {
        if (typeof body.questionPaperUrl !== "string" || !isHttpUrl(body.questionPaperUrl)) {
          return res.status(400).json({ message: "questionPaperUrl must be a valid http(s) URL" });
        }
        exam.questionPaperUrl = body.questionPaperUrl.trim();
      }
      if (body.instructions !== undefined) {
        if (typeof body.instructions !== "string") {
          return res.status(400).json({ message: "instructions must be a string" });
        }
        exam.instructions = body.instructions.trim();
      }
      if (body.maxPhotos !== undefined) {
        const max = Number(body.maxPhotos);
        if (!Number.isInteger(max) || max < 1 || max > 20) {
          return res.status(400).json({ message: "maxPhotos must be between 1 and 20" });
        }
        exam.maxPhotos = max;
      }
      if (body.totalMarks !== undefined) {
        const marks = toFiniteNumber(body.totalMarks);
        if (marks === null || marks <= 0 || marks > 10000) {
          return res.status(400).json({ message: "totalMarks must be greater than 0 and at most 10000" });
        }
        exam.totalMarks = marks;
      }
      if (!isHttpUrl(exam.questionPaperUrl)) {
        return res.status(400).json({ message: "questionPaperUrl must be a valid http(s) URL" });
      }
      if (!(Number(exam.totalMarks) > 0)) {
        return res.status(400).json({ message: "totalMarks must be greater than 0" });
      }
    } else {
      if (body.questionPaperUrl !== undefined && body.questionPaperUrl !== "") {
        return res.status(400).json({ message: "questionPaperUrl is only for written exams" });
      }
      if (body.instructions !== undefined && body.instructions !== "") {
        return res.status(400).json({ message: "instructions are only for written exams" });
      }
      if (body.maxPhotos !== undefined) {
        return res.status(400).json({ message: "maxPhotos is only for written exams" });
      }
      // totalMarks for MCQ exams is calculated from questions; ignore if sent
    }

    if (exam.totalMarks > 0 && exam.passMarks > exam.totalMarks) {
      return res.status(400).json({ message: "passMarks must be at most totalMarks" });
    }

    if (exam.endAt <= exam.startAt) {
      return res
        .status(400)
        .json({ message: "End time must be after start time" });
    }

    await exam.save();
    res.json({ message: "Exam updated", exam });
  } catch (error) {
    if (error.name === "ValidationError") {
      return res.status(400).json({ message: error.message });
    }
    console.error("Update exam error:", error);
    res.status(500).json({ message: "Something went wrong" });
  }
};

// Shared usage snapshot for an exam, including written-answer photos
const getExamUsage = async (examId) => {
  const attempts = await Attempt.find({ exam: examId }).select("status photos");
  const questions = await Question.countDocuments({ exam: examId });
  let photos = 0;
  for (const attempt of attempts) {
    if (Array.isArray(attempt.photos)) photos += attempt.photos.length;
  }
  return {
    questions,
    attempts: attempts.length,
    submitted: attempts.filter((a) => a.status === "submitted").length,
    inProgress: attempts.filter((a) => a.status === "in_progress").length,
    photos,
  };
};

// Admin: usage before deleting an exam
const getExamUsageController = async (req, res) => {
  try {
    const { id } = req.params;
    if (!isObjectId(id)) {
      return res.status(404).json({ message: "Exam not found" });
    }
    const exam = await Exam.exists({ _id: id });
    if (!exam) {
      return res.status(404).json({ message: "Exam not found" });
    }
    res.json(await getExamUsage(id));
  } catch (error) {
    console.error("Get exam usage error:", error);
    res.status(500).json({ message: "Something went wrong" });
  }
};

// Admin: delete an exam (requires ?force=true when students have attempts)
const deleteExam = async (req, res) => {
  try {
    const { id } = req.params;
    if (!isObjectId(id)) {
      return res.status(404).json({ message: "Exam not found" });
    }

    const exam = await Exam.findById(id);
    if (!exam) {
      return res.status(404).json({ message: "Exam not found" });
    }

    const usage = await getExamUsage(exam._id);
    if (usage.attempts > 0 && req.query.force !== "true") {
      return res.status(409).json({
        message: "This exam has student attempts",
        code: "EXAM_HAS_ATTEMPTS",
        usage,
      });
    }

    const attempts = await Attempt.find({ exam: exam._id }).select("photos");
    const publicIds = [];
    for (const attempt of attempts) {
      for (const photo of attempt.photos || []) {
        if (photo && photo.publicId) publicIds.push(photo.publicId);
      }
    }

    // Best effort: Cloudinary failures must not block the database deletion
    const cloudinaryResult = await destroyManyByPublicIds(publicIds);

    await Attempt.deleteMany({ exam: exam._id });
    await Question.deleteMany({ exam: exam._id });
    await exam.deleteOne();

    auditLog(req, "exam.delete", exam._id, {
      attempts: usage.attempts,
      questions: usage.questions,
      photos: usage.photos,
      force: req.query.force === "true",
    });

    res.json({
      message: "Exam deleted",
      deleted: {
        questions: usage.questions,
        attempts: usage.attempts,
        photos: usage.photos,
      },
      cloudinary: {
        deleted: cloudinaryResult.deleted,
        failed: cloudinaryResult.failed,
      },
    });
  } catch (error) {
    console.error("Delete exam error:", error);
    res.status(500).json({ message: "Something went wrong" });
  }
};

module.exports = {
  createExam,
  getPublicExams,
  getAllExamsAdmin,
  updateExam,
  getExamUsage: getExamUsageController,
  deleteExam,
};
