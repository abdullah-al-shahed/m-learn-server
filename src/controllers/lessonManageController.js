const mongoose = require("mongoose");
const Lesson = require("../models/Lesson");
const { extractYoutubeId } = require("../utils/parseYoutube");

// Admin: edit a lesson (title, video, order, PDF link)
const updateLesson = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      return res.status(404).json({ message: "Lesson not found" });
    }

    const lesson = await Lesson.findById(id);
    if (!lesson) {
      return res.status(404).json({ message: "Lesson not found" });
    }

    const body = req.body || {};

    if (body.title !== undefined) lesson.title = String(body.title).trim();
    if (body.order !== undefined) lesson.order = Number(body.order);
    if (body.pdfLink !== undefined) lesson.pdfLink = body.pdfLink;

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
    if (!mongoose.isValidObjectId(id)) {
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