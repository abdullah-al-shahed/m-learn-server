const Resource = require("../models/Resource");
const { resourceDto } = require("../utils/resourceDto");

const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Student: published resources (filters optional and combinable)
const listResources = async (req, res) => {
  try {
    res.set("Cache-Control", "private, max-age=30");

    const filter = { isPublished: true };

    if (req.query.category) {
      filter.category = String(req.query.category);
    }

    if (req.query.subject) {
      filter.subject = String(req.query.subject).trim();
    }

    const search = String(req.query.search || "").trim().slice(0, 100);
    if (search) {
      const regex = new RegExp(escapeRegex(search), "i");
      filter.$or = [{ title: regex }, { subject: regex }];
    }

    const [resources, subjects] = await Promise.all([
      Resource.find(filter).sort({ createdAt: -1 }).limit(1000).lean(),
      Resource.distinct("subject", { isPublished: true, subject: { $ne: "" } }),
    ]);

    const sortedSubjects = subjects
      .filter((subject) => typeof subject === "string" && subject.trim() !== "")
      .sort((a, b) => a.localeCompare(b));

    res.json({
      count: resources.length,
      subjects: sortedSubjects,
      resources: resources.map(resourceDto),
    });
  } catch (error) {
    console.error("List resources error:", error);
    res.status(500).json({ message: "Something went wrong" });
  }
};

module.exports = { listResources };
