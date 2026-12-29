const SiteSettings = require("../models/SiteSettings");
const { withDefaults } = require("../utils/siteSettings");

const GROUPS = [
  "teacher",
  "contact",
  "social",
  "heroPrimaryCta",
  "heroSecondaryCta",
  "why",
  "teacherSection",
  "cta",
  "sections",
  "authBrand",
];

// Every scalar field accepted by PUT, with its validation rule
const SCALAR_RULES = {
  siteName: { min: 2, max: 60 },
  tagline: { max: 160 },
  heroBadge: {},
  heroTitle: { max: 120 },
  heroSubtitle: { max: 300 },
  logoUrl: { url: "strict" },
  heroImageUrl: { url: "strict" },
  "teacher.name": {},
  "teacher.title": {},
  "teacher.bio": { max: 800 },
  "teacher.photoUrl": { url: "loose" },
  "contact.phone": {},
  "contact.whatsapp": {},
  "contact.email": {},
  "contact.address": {},
  "contact.hours": {},
  "social.facebook": { url: "loose" },
  "social.youtube": { url: "loose" },
  "heroPrimaryCta.label": { max: 40 },
  "heroPrimaryCta.href": { href: true },
  "heroSecondaryCta.label": { max: 40 },
  "heroSecondaryCta.href": { href: true },
  "why.title": { max: 120 },
  "why.subtitle": { max: 400 },
  "teacherSection.title": { max: 120 },
  "teacherSection.subtitle": { max: 400 },
  "cta.title": { max: 120 },
  "cta.body": { max: 400 },
  "cta.joinLabel": { max: 40 },
  "cta.whatsappLabel": { max: 40 },
  "sections.coursesTitle": { max: 120 },
  "sections.coursesSubtitle": { max: 400 },
  "sections.guardianTitle": { max: 120 },
  "sections.guardianSubtitle": { max: 400 },
  "sections.storiesTitle": { max: 120 },
  "sections.storiesSubtitle": { max: 400 },
  "sections.faqTitle": { max: 120 },
  "sections.faqSubtitle": { max: 400 },
  "authBrand.headline": { max: 120 },
  "authBrand.body": { max: 400 },
};

const isPlainObject = (value) =>
  Boolean(value && typeof value === "object" && !Array.isArray(value));
const isUrl = (value) => value === "" || /^https?:\/\//i.test(value);
const isStrictUrl = (value) => {
  if (value === "") return true;
  try {
    const parsed = new URL(value);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
};
const isHref = (value) => {
  if (value === "") return true;
  if (value.startsWith("/") || value.startsWith("#")) return true;
  return isStrictUrl(value);
};

// Accepts both nested objects ({ why: { title: "..." } }) and dotted keys
const pickScalarValues = (body) => {
  const values = {};
  for (const path of Object.keys(SCALAR_RULES)) {
    const dot = path.indexOf(".");
    if (dot === -1) {
      if (body[path] !== undefined) values[path] = body[path];
      continue;
    }
    const group = path.slice(0, dot);
    const key = path.slice(dot + 1);
    if (isPlainObject(body[group]) && body[group][key] !== undefined) {
      values[path] = body[group][key];
    } else if (body[path] !== undefined) {
      values[path] = body[path];
    }
  }
  return values;
};

// Returns a dotted $set with only the fields that were sent, or an error message
const buildSet = (body) => {
  const set = {};

  for (const group of GROUPS) {
    if (body[group] !== undefined && !isPlainObject(body[group])) {
      return `${group} must be an object`;
    }
  }

  for (const [path, raw] of Object.entries(pickScalarValues(body))) {
    const rule = SCALAR_RULES[path];
    if (typeof raw !== "string") return `${path} must be a string`;
    const value = raw.trim();

    if (rule.min && value.length < rule.min) {
      return `${path} must be at least ${rule.min} characters`;
    }
    if (rule.max && value.length > rule.max) {
      return `${path} must be at most ${rule.max} characters`;
    }
    if (rule.url === "loose" && !isUrl(value)) {
      return `${path} must be empty or an http(s) URL`;
    }
    if (rule.url === "strict" && !isStrictUrl(value)) {
      return `${path} must be empty or an http(s) URL`;
    }
    if (rule.href && !isHref(value)) {
      return `${path} must be empty, /path, #anchor or an http(s) URL`;
    }
    set[path] = value;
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

  if (body.footerLinks !== undefined) {
    if (!Array.isArray(body.footerLinks)) return "footerLinks must be an array";
    if (body.footerLinks.length > 6) {
      return "footerLinks must have at most 6 items";
    }

    const links = [];
    for (let i = 0; i < body.footerLinks.length; i += 1) {
      const item = body.footerLinks[i];
      if (!isPlainObject(item)) return `footerLinks[${i}] must be an object`;
      if (typeof item.label !== "string") {
        return `footerLinks[${i}].label must be a string`;
      }
      if (typeof item.href !== "string") {
        return `footerLinks[${i}].href must be a string`;
      }
      const label = item.label.trim();
      const href = item.href.trim();
      if (!label) return `footerLinks[${i}].label is required`;
      if (!href) return `footerLinks[${i}].href is required`;
      if (label.length > 40) {
        return `footerLinks[${i}].label must be at most 40 characters`;
      }
      if (!isHref(href)) {
        return `footerLinks[${i}].href must be /path, #anchor or an http(s) URL`;
      }
      links.push({ label, href });
    }
    set.footerLinks = links;
  }

  const rawCards =
    body["why.cards"] !== undefined
      ? body["why.cards"]
      : isPlainObject(body.why)
        ? body.why.cards
        : undefined;

  if (rawCards !== undefined) {
    if (!Array.isArray(rawCards)) return "why.cards must be an array";
    if (rawCards.length > 6) return "why.cards must have at most 6 items";

    const cards = [];
    for (let i = 0; i < rawCards.length; i += 1) {
      const item = rawCards[i];
      if (!isPlainObject(item)) return `why.cards[${i}] must be an object`;
      if (typeof item.title !== "string") {
        return `why.cards[${i}].title must be a string`;
      }
      if (typeof item.body !== "string") {
        return `why.cards[${i}].body must be a string`;
      }
      const title = item.title.trim();
      const text = item.body.trim();
      if (!title) return `why.cards[${i}].title is required`;
      if (!text) return `why.cards[${i}].body is required`;
      if (title.length > 120) {
        return `why.cards[${i}].title must be at most 120 characters`;
      }
      if (text.length > 400) {
        return `why.cards[${i}].body must be at most 400 characters`;
      }
      cards.push({ title, body: text });
    }
    set["why.cards"] = cards;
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
