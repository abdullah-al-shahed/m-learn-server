const mongoose = require("mongoose");
const { DEFAULT_SETTINGS } = require("../utils/siteSettings");

const isOptionalUrl = (value) =>
  value === "" || /^https?:\/\//i.test(String(value || ""));

const statSchema = new mongoose.Schema(
  {
    value: { type: String, trim: true, default: "", maxlength: 20 },
    label: { type: String, trim: true, default: "", maxlength: 40 },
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
  },
  { timestamps: true }
);

module.exports = mongoose.model("SiteSettings", settingsSchema);
