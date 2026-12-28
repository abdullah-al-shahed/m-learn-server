const SiteSettings = require("../models/SiteSettings");
const { withDefaults } = require("../utils/siteSettings");

const TOP_FIELDS = ["siteName", "tagline", "heroBadge", "heroTitle", "heroSubtitle"];
const GROUP_FIELDS = {
  teacher: ["name", "title", "bio", "photoUrl"],
  contact: ["phone", "whatsapp", "email", "address", "hours"],
  social: ["facebook", "youtube"],
};

const isPlainObject = (value) =>
  Boolean(value && typeof value === "object" && !Array.isArray(value));
const isUrl = (value) => value === "" || /^https?:\/\//i.test(value);

// Returns a dotted $set with only the fields that were sent, or an error message
const buildSet = (body) => {
  const set = {};

  for (const field of TOP_FIELDS) {
    if (body[field] === undefined) continue;
    if (typeof body[field] !== "string") return `${field} must be a string`;
    const value = body[field].trim();
    if (field === "heroTitle" && value.length > 120) {
      return "heroTitle must be at most 120 characters";
    }
    if (field === "heroSubtitle" && value.length > 300) {
      return "heroSubtitle must be at most 300 characters";
    }
    set[field] = value;
  }

  if (body.stats !== undefined) {
    if (!Array.isArray(body.stats)) return "stats must be an array";
    if (body.stats.length > 4) return "stats must have at most 4 items";

    const stats = [];
    for (const item of body.stats) {
      if (!isPlainObject(item)) return "Each stat must be an object";
      const value = item.value === undefined ? "" : item.value;
      const label = item.label === undefined ? "" : item.label;
      if (typeof value !== "string" || typeof label !== "string") {
        return "Stat value and label must be strings";
      }
      const trimmedValue = value.trim();
      const trimmedLabel = label.trim();
      if (trimmedValue.length > 20) {
        return "Stat value must be at most 20 characters";
      }
      if (trimmedLabel.length > 40) {
        return "Stat label must be at most 40 characters";
      }
      stats.push({ value: trimmedValue, label: trimmedLabel });
    }
    set.stats = stats;
  }

  for (const [group, keys] of Object.entries(GROUP_FIELDS)) {
    if (body[group] === undefined) continue;
    if (!isPlainObject(body[group])) return `${group} must be an object`;

    for (const key of keys) {
      const raw = body[group][key];
      if (raw === undefined) continue;
      if (typeof raw !== "string") return `${group}.${key} must be a string`;
      const value = raw.trim();

      if (group === "teacher" && key === "bio" && value.length > 800) {
        return "teacher.bio must be at most 800 characters";
      }
      if (
        (group === "teacher" && key === "photoUrl") ||
        (group === "social" && (key === "facebook" || key === "youtube"))
      ) {
        if (!isUrl(value)) {
          return `${group}.${key} must be empty or an http(s) URL`;
        }
      }
      set[`${group}.${key}`] = value;
    }
  }

  return set;
};

// Admin: full settings object with defaults filled in
const getSettings = async (req, res) => {
  try {
    const doc = await SiteSettings.findOne({ key: "main" }).lean();
    res.json({ settings: withDefaults(doc) });
  } catch (error) {
    console.error("Get settings error:", error);
    res.status(500).json({ message: "Something went wrong" });
  }
};

// Admin: partial update, only the sent fields change
const updateSettings = async (req, res) => {
  try {
    const set = buildSet(req.body || {});
    if (typeof set === "string") {
      return res.status(400).json({ message: set });
    }

    if (Object.keys(set).length === 0) {
      const doc = await SiteSettings.findOne({ key: "main" }).lean();
      return res.json({ settings: withDefaults(doc) });
    }

    const doc = await SiteSettings.findOneAndUpdate(
      { key: "main" },
      { $set: set },
      { upsert: true, new: true, runValidators: true }
    ).lean();

    res.json({ settings: withDefaults(doc) });
  } catch (error) {
    if (error.name === "ValidationError") {
      return res.status(400).json({ message: error.message });
    }
    console.error("Update settings error:", error);
    res.status(500).json({ message: "Something went wrong" });
  }
};

module.exports = { getSettings, updateSettings };
