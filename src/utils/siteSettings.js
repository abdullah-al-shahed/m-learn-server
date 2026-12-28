// Default site settings, also used to fill missing fields when saving a partial document
const DEFAULT_SETTINGS = {
  siteName: "Mamun's Learning Academy",
  tagline: "Learn with video lessons and take exams online, from your phone or computer.",
  heroBadge: "For students of every class",
  heroTitle: "Learn the easy way, grow with joy",
  heroSubtitle: "Video lessons, practice and exams, made simple for children. Join today.",
  stats: [],
  teacher: {
    name: "Mamun Sir",
    title: "",
    bio: "",
    photoUrl: "",
  },
  contact: {
    phone: "",
    whatsapp: "",
    email: "",
    address: "",
    hours: "",
  },
  social: {
    facebook: "",
    youtube: "",
  },
};

const TOP_LEVEL_FIELDS = ["siteName", "tagline", "heroBadge", "heroTitle", "heroSubtitle"];
const GROUP_FIELDS = {
  teacher: ["name", "title", "bio", "photoUrl"],
  contact: ["phone", "whatsapp", "email", "address", "hours"],
  social: ["facebook", "youtube"],
};

// Returns a plain Settings object with every field present (no Mongoose internals)
const withDefaults = (doc) => {
  const raw = doc && typeof doc.toObject === "function" ? doc.toObject() : doc || {};
  const result = {};

  for (const field of TOP_LEVEL_FIELDS) {
    result[field] =
      typeof raw[field] === "string" ? raw[field] : DEFAULT_SETTINGS[field];
  }

  result.stats = Array.isArray(raw.stats)
    ? raw.stats.slice(0, 4).map((item) => ({
        value: item && typeof item.value === "string" ? item.value : "",
        label: item && typeof item.label === "string" ? item.label : "",
      }))
    : [];

  for (const [group, keys] of Object.entries(GROUP_FIELDS)) {
    const source = raw[group] && typeof raw[group] === "object" ? raw[group] : {};
    result[group] = {};
    for (const key of keys) {
      result[group][key] =
        typeof source[key] === "string"
          ? source[key]
          : DEFAULT_SETTINGS[group][key];
    }
  }

  return result;
};

module.exports = { DEFAULT_SETTINGS, defaults: DEFAULT_SETTINGS, withDefaults };
