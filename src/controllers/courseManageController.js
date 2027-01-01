const mongoose = require("mongoose");
const Course = require("../models/Course");
const Lesson = require("../models/Lesson");
const Enrollment = require("../models/Enrollment");
const Exam = require("../models/Exam");
const Question = require("../models/Question");
const Attempt = require("../models/Attempt");

// Only these fields can be edited
const EDITABLE = ["title", "subject", "level", "fee", "description", "image", "coverUrl", "status"];

// Admin: edit a course
const updateCourse = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      return res.status(404).json({ message: "Course not found" });
    }

    const course = await Course.findById(id);
    if (!course) {
      return res.status(404).json({ message: "Course not found" });
    }

    const body = req.body || {};

    if (body.coverUrl !== undefined) {
      if (typeof body.coverUrl !== "string") {
        return res.status(400).json({ message: "coverUrl must be a string" });
      }
      const trimmedCover = body.coverUrl.trim();
      if (trimmedCover !== "") {
        let parsed;
        try {
          parsed = new URL(trimmedCover);
        } catch {
          return res.status(400).json({ message: "coverUrl must be a valid http(s) URL" });
        }
        if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
          return res.status(400).json({ message: "coverUrl must be a valid http(s) URL" });
        }
        if (trimmedCover.length > 500) {
          return res.status(400).json({ message: "coverUrl must be at most 500 characters" });
        }
      }
      body.coverUrl = trimmedCover;
    }

    for (const field of EDITABLE) {
      if (body[field] !== undefined) course[field] = body[field];
    }
    if (typeof course.title === "string") course.title = course.title.trim();

    await course.save();
    res.json({ course });
  } catch (error) {
    if (error.name === "ValidationError") {
      const first = Object.values(error.errors)[0];
      return res.status(400).json({ message: first.message });
    }
    console.error("Update course error:", error);
    res.status(500).json({ message: "Something went wrong" });
  }
};

// Admin: delete a course (refused if students already have exam results)
const deleteCourse = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      return res.status(404).json({ message: "Course not found" });
    }

    const course = await Course.findById(id);
    if (!course) {
      return res.status(404).json({ message: "Course not found" });
    }

    const exams = await Exam.find({ course: course._id }).select("_id");
    const examIds = exams.map((exam) => exam._id);

    const results = await Attempt.countDocuments({
      exam: { $in: examIds },
      status: "submitted",
    });
    if (results > 0) {
      return res.status(409).json({
        message:
          "This course has exam results, so it can't be deleted. Set its status to closed instead.",
      });
    }

    await Attempt.deleteMany({ exam: { $in: examIds } }); // unfinished attempts only
    await Question.deleteMany({ exam: { $in: examIds } });
    await Exam.deleteMany({ _id: { $in: examIds } });
    await Lesson.deleteMany({ course: course._id });
    await Enrollment.deleteMany({ course: course._id });
    await course.deleteOne();

    res.json({ message: "Course deleted" });
  } catch (error) {
    console.error("Delete course error:", error);
    res.status(500).json({ message: "Something went wrong" });
  }
};

module.exports = { updateCourse, deleteCourse };