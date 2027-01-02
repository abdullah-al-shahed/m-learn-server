const mongoose = require("mongoose");
const Lesson = require("../models/Lesson");
const { extractYoutubeId } = require("../utils/parseYoutube");
const { isHttpUrl, isObjectId, toFiniteNumber } = require("../utils/validators");

// Admin: edit a lesson (title, video, order, PDF link)
const updateLesson = async (req, res) => {
  try {
    const { id } = req.params;
    if (!isObjectId(id)) {
      return res.status(404).json({ message: "Lesson not found" });
    }

    const lesson = await Lesson.findById(id);
    if (!lesson) {
      return res.status(404).json({ message: "Lesson not found" });
    }

    const body = req.body || {};

    if (body.title !== undefined) lesson.title = String(body.title).trim();
    if (body.order !== undefined) {
      const order = toFiniteNumber(body.order);
      if (order === null || !Number.isInteger(order) || order < 0 || order > 10000) {
        return res.status(400).json({ message: "Order must be an integer between 0 and 10000" });
      }
      lesson.order = order;
    }
    if (body.pdfLink !== undefined) {
      if (typeof body.pdfLink !== "string") {
        return res.status(400).json({ message: "pdfLink must be a string" });
      }
      const trimmedPdf = body.pdfLink.trim();
      if (trimmedPdf !== "" && !isHttpUrl(trimmedPdf)) {
        return res.status(400).json({ message: "pdfLink must be a valid http(s) URL" });
      }
      lesson.pdfLink = trimmedPdf;
    }

    // The video can be sent as a link or a plain ID
    const video = body.youtubeId ?? body.youtubeUrl ?? body.youtube;
    if (video !== undefined) {
      const youtubeId = extractYoutubeId(video);
      if (!youtubeId) {
        return res.status(400).json({ message: "Enter a valid YouTube link or video ID" });
      }
      lesson.youtubeId = youtubeId;
    }

    await lesson.save();
    res.json({ lesson });
  } catch (error) {
    if (error.name === "ValidationError") {
      const first = Object.values(error.errors)[0];
      return res.status(400).json({ message: first.message });
    }
    console.error("Update lesson error:", error);
    res.status(500).json({ message: "Something went wrong" });
  }
};

// Admin: delete a lesson
const deleteLesson = async (req, res) => {
  try {
    const { id } = req.params;
    if (!isObjectId(id)) {
      return res.status(404).json({ message: "Lesson not found" });
    }

    const lesson = await Lesson.findByIdAndDelete(id);
    if (!lesson) {
      return res.status(404).json({ message: "Lesson not found" });
    }

    res.json({ message: "Lesson deleted" });
  } catch (error) {
    console.error("Delete lesson error:", error);
    res.status(500).json({ message: "Something went wrong" });
  }
};

module.exports = { updateLesson, deleteLesson };