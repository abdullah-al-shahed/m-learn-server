const Review = require("../models/Review");
const Faq = require("../models/Faq");
const Notice = require("../models/Notice");
const SiteSettings = require("../models/SiteSettings");
const { withDefaults } = require("../utils/siteSettings");
const { reviewDto, faqDto, noticeDto } = require("../utils/contentDto");

const CACHE_CONTROL = "public, max-age=30, stale-while-revalidate=120";

// Public: everything the home page needs
const getHome = async (req, res) => {
  try {
    res.set("Cache-Control", CACHE_CONTROL);

    const [settings, reviews, faqs, notices] = await Promise.all([
      SiteSettings.findOne({ key: "main" }).lean(),
      Review.find({ isVisible: true }).sort({ order: 1, createdAt: -1 }).lean(),
      Faq.find({ isVisible: true }).sort({ order: 1, createdAt: -1 }).lean(),
      Notice.find({ isVisible: true })
        .sort({ isImportant: -1, createdAt: -1 })
        .limit(5)
        .lean(),
    ]);

    res.json({
      settings: withDefaults(settings),
      reviews: reviews.map(reviewDto),
      faqs: faqs.map(faqDto),
      notices: notices.map(noticeDto),
    });
  } catch (error) {
    console.error("Get home content error:", error);
    res.status(500).json({ message: "Something went wrong" });
  }
};

// Public: visible notices, important first then newest
const getNotices = async (req, res) => {
  try {
    res.set("Cache-Control", CACHE_CONTROL);

    const parsed = Number.parseInt(req.query.limit, 10);
    const limit =
      Number.isInteger(parsed) && parsed > 0 ? Math.min(parsed, 50) : 20;

    const notices = await Notice.find({ isVisible: true })
      .sort({ isImportant: -1, createdAt: -1 })
      .limit(limit)
      .lean();

    res.json({ notices: notices.map(noticeDto) });
  } catch (error) {
    console.error("Get notices error:", error);
    res.status(500).json({ message: "Something went wrong" });
  }
};

module.exports = { getHome, getNotices };
