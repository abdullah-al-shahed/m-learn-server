const mongoose = require("mongoose");
const { DEFAULT_SETTINGS } = require("../utils/siteSettings");

const isOptionalUrl = (value) =>
  value === "" || /^https?:\/\//i.test(String(value || ""));

const isStrictOptionalUrl = (value) => {
  if (value === "") return true;
  try {
    const parsed = new URL(String(value));
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
};

const isOptionalHref = (value) => {
  if (value === "") return true;
  if (value.startsWith("/") || value.startsWith("#")) return true;
  return isStrictOptionalUrl(value);
};

const statSchema = new mongoose.Schema(
  {
    value: { type: String, trim: true, default: "", maxlength: 20 },
    label: { type: String, trim: true, default: "", maxlength: 40 },
  },
  { _id: false }
);

const linkSchema = new mongoose.Schema(
  {
    label: { type: String, trim: true, default: "", maxlength: 40 },
    href: {
      type: String,
      trim: true,
      default: "",
      validate: {
        validator: isOptionalHref,
        message: "href must be empty, /path, #anchor or an http(s) URL",
      },
    },
  },
  { _id: false }
);

const whyCardSchema = new mongoose.Schema(
  {
    title: { type: String, trim: true, default: "", maxlength: 120 },
    body: { type: String, trim: true, default: "", maxlength: 400 },
  },
  { _id: false }
);

const settingsSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      required: true,
      unique: true,
      default: "main",
    },
    siteName: {
      type: String,
      trim: true,
      default: DEFAULT_SETTINGS.siteName,
    },
    tagline: {
      type: String,
      trim: true,
      default: DEFAULT_SETTINGS.tagline,
    },
    heroBadge: {
      type: String,
      trim: true,
      default: DEFAULT_SETTINGS.heroBadge,
    },
    heroTitle: {
      type: String,
      trim: true,
      maxlength: 120,
      default: DEFAULT_SETTINGS.heroTitle,
    },
    heroSubtitle: {
      type: String,
      trim: true,
      maxlength: 300,
      default: DEFAULT_SETTINGS.heroSubtitle,
    },
    stats: {
      type: [statSchema],
      default: () => [],
      validate: {
        validator: (value) => Array.isArray(value) && value.length <= 4,
        message: "At most 4 stats are allowed",
      },
    },
    teacher: {
      name: {
        type: String,
        trim: true,
        default: DEFAULT_SETTINGS.teacher.name,
      },
      title: {
        type: String,
        trim: true,
        default: DEFAULT_SETTINGS.teacher.title,
      },
      bio: {
        type: String,
        trim: true,
        maxlength: 800,
        default: DEFAULT_SETTINGS.teacher.bio,
      },
      photoUrl: {
        type: String,
        trim: true,
        default: DEFAULT_SETTINGS.teacher.photoUrl,
        validate: {
          validator: isOptionalUrl,
          message: "photoUrl must be empty or an http(s) URL",
        },
      },
    },
    contact: {
      phone: { type: String, trim: true, default: "" },
      whatsapp: { type: String, trim: true, default: "" },
      email: { type: String, trim: true, default: "" },
      address: { type: String, trim: true, default: "" },
      hours: { type: String, trim: true, default: "" },
    },
    social: {
      facebook: {
        type: String,
        trim: true,
        default: "",
        validate: {
          validator: isOptionalUrl,
          message: "Facebook must be empty or an http(s) URL",
        },
      },
      youtube: {
        type: String,
        trim: true,
        default: "",
        validate: {
          validator: isOptionalUrl,
          message: "YouTube must be empty or an http(s) URL",
        },
      },
    },
    logoUrl: {
      type: String,
      trim: true,
      default: "",
      validate: {
        validator: isStrictOptionalUrl,
        message: "logoUrl must be empty or an http(s) URL",
      },
    },
    heroImageUrl: {
      type: String,
      trim: true,
      default: "",
      validate: {
        validator: isStrictOptionalUrl,
        message: "heroImageUrl must be empty or an http(s) URL",
      },
    },
    heroPrimaryCta: {
      type: linkSchema,
      default: () => ({}),
    },
    heroSecondaryCta: {
      type: linkSchema,
      default: () => ({}),
    },
    why: {
      title: { type: String, trim: true, default: "", maxlength: 120 },
      subtitle: { type: String, trim: true, default: "", maxlength: 400 },
      cards: {
        type: [whyCardSchema],
        default: () => [],
        validate: {
          validator: (value) => Array.isArray(value) && value.length <= 6,
          message: "why.cards must have at most 6 items",
        },
      },
    },
    teacherSection: {
      title: { type: String, trim: true, default: "", maxlength: 120 },
      subtitle: { type: String, trim: true, default: "", maxlength: 400 },
    },
    cta: {
      title: { type: String, trim: true, default: "", maxlength: 120 },
      body: { type: String, trim: true, default: "", maxlength: 400 },
      joinLabel: { type: String, trim: true, default: "", maxlength: 40 },
      whatsappLabel: { type: String, trim: true, default: "", maxlength: 40 },
    },
    footerLinks: {
      type: [linkSchema],
      default: () => [],
      validate: {
        validator: (value) => Array.isArray(value) && value.length <= 6,
        message: "footerLinks must have at most 6 items",
      },
    },
    sections: {
      coursesTitle: { type: String, trim: true, default: "", maxlength: 120 },
      coursesSubtitle: { type: String, trim: true, default: "", maxlength: 400 },
      guardianTitle: { type: String, trim: true, default: "", maxlength: 120 },
      guardianSubtitle: { type: String, trim: true, default: "", maxlength: 400 },
      storiesTitle: { type: String, trim: true, default: "", maxlength: 120 },
      storiesSubtitle: { type: String, trim: true, default: "", maxlength: 400 },
      faqTitle: { type: String, trim: true, default: "", maxlength: 120 },
      faqSubtitle: { type: String, trim: true, default: "", maxlength: 400 },
    },
    authBrand: {
      headline: { type: String, trim: true, default: "", maxlength: 120 },
      body: { type: String, trim: true, default: "", maxlength: 400 },
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model("SiteSettings", settingsSchema);
