const Attempt = require("../models/Attempt");
const Course = require("../models/Course");
const Exam = require("../models/Exam");
const Notice = require("../models/Notice");
const Resource = require("../models/Resource");
const { finalizeExpiredForStudent } = require("../utils/attemptFinalize");

const NEW_NOTICE_DAYS = 7;

const visibleNoticeFilter = { isVisible: true };

const getStudentSummary = async (req, res) => {
  try {
    const now = new Date();
    const newNoticeSince = new Date(now.getTime() - NEW_NOTICE_DAYS * 24 * 60 * 60 * 1000);

    await finalizeExpiredForStudent(req.user._id);

    const liveFilter = {
      isPublished: true,
      startAt: { $lte: now },
      endAt: { $gt: now },
    };

    const [
      liveExams,
      liveMcq,
      liveWritten,
      upcomingExams,
      completedExams,
      courses,
      newNotices,
      resources,
      latestNoticeDoc,
    ] = await Promise.all([
      Exam.countDocuments(liveFilter),
      Exam.countDocuments({ ...liveFilter, kind: { $ne: "written" } }),
      Exam.countDocuments({ ...liveFilter, kind: "written" }),
      Exam.countDocuments({
        isPublished: true,
        startAt: { $gt: now },
      }),
      Attempt.countDocuments({
        student: req.user._id,
        status: "submitted",
      }),
      Course.countDocuments({ status: "active" }),
      Notice.countDocuments({
        ...visibleNoticeFilter,
        createdAt: { $gte: newNoticeSince },
      }),
      Resource.countDocuments({ isPublished: true }),
      Notice.findOne(visibleNoticeFilter)
        .sort({ isImportant: -1, createdAt: -1 })
        .select("title isImportant createdAt")
        .lean(),
    ]);

    res.json({
      liveExams,
      liveMcq,
      liveWritten,
      upcomingExams,
      completedExams,
      courses,
      newNotices,
      resources,
      latestNotice: latestNoticeDoc
        ? {
            id: String(latestNoticeDoc._id),
            title: latestNoticeDoc.title,
            important: Boolean(latestNoticeDoc.isImportant),
            createdAt: new Date(latestNoticeDoc.createdAt).toISOString(),
          }
        : null,
    });
  } catch (error) {
    console.error("Get student summary error:", error);
    res.status(500).json({ message: "Something went wrong" });
  }
};

module.exports = { getStudentSummary };
