// Structural defaults only: "" / [] mean "not set" to the client.
const DEFAULT_SETTINGS = {
  siteName: "Mamun's Learning Academy",
  tagline: "",
  heroBadge: "",
  heroTitle: "",
  heroSubtitle: "",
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
  logoUrl: "",
  heroImageUrl: "",
  heroPrimaryCta: { label: "", href: "" },
  heroSecondaryCta: { label: "", href: "" },
  why: { title: "", subtitle: "", cards: [] },
  teacherSection: { title: "", subtitle: "" },
  cta: { title: "", body: "", joinLabel: "", whatsappLabel: "" },
  footerLinks: [],
  sections: {
    coursesTitle: "",
    coursesSubtitle: "",
    guardianTitle: "",
    guardianSubtitle: "",
    storiesTitle: "",
    storiesSubtitle: "",
    faqTitle: "",
    faqSubtitle: "",
  },
  authBrand: { headline: "", body: "" },
};

const TOP_LEVEL_FIELDS = [
  "siteName",
  "tagline",
  "heroBadge",
  "heroTitle",
  "heroSubtitle",
  "logoUrl",
  "heroImageUrl",
];

const GROUP_FIELDS = {
  teacher: ["name", "title", "bio", "photoUrl"],
  contact: ["phone", "whatsapp", "email", "address", "hours"],
  social: ["facebook", "youtube"],
  heroPrimaryCta: ["label", "href"],
  heroSecondaryCta: ["label", "href"],
  why: ["title", "subtitle"],
  teacherSection: ["title", "subtitle"],
  cta: ["title", "body", "joinLabel", "whatsappLabel"],
  sections: [
    "coursesTitle",
    "coursesSubtitle",
    "guardianTitle",
    "guardianSubtitle",
    "storiesTitle",
    "storiesSubtitle",
    "faqTitle",
    "faqSubtitle",
  ],
  authBrand: ["headline", "body"],
};

const ARRAY_FIELDS = {
  stats: { keys: ["value", "label"], max: 4 },
  footerLinks: { keys: ["label", "href"], max: 6 },
};

const isPlainObject = (value) =>
  Boolean(value && typeof value === "object" && !Array.isArray(value));
const pickString = (value, fallback = "") =>
  typeof value === "string" ? value : fallback;

const mapArray = (items, { keys, max }) =>
  Array.isArray(items)
    ? items.slice(0, max).map((item) => {
        const source = isPlainObject(item) ? item : {};
        const mapped = {};
        for (const key of keys) mapped[key] = pickString(source[key]);
        return mapped;
      })
    : [];

// Returns a plain Settings object with every field present (no Mongoose internals)
const withDefaults = (doc) => {
  const raw = doc && typeof doc.toObject === "function" ? doc.toObject() : doc || {};
  const result = {};

  for (const field of TOP_LEVEL_FIELDS) {
    result[field] = pickString(raw[field], DEFAULT_SETTINGS[field]);
  }

  for (const [field, descriptor] of Object.entries(ARRAY_FIELDS)) {
    result[field] = mapArray(raw[field], descriptor);
  }

  for (const [group, keys] of Object.entries(GROUP_FIELDS)) {
    const source = isPlainObject(raw[group]) ? raw[group] : {};
    result[group] = {};
    for (const key of keys) {
      result[group][key] = pickString(
        source[key],
        DEFAULT_SETTINGS[group][key]
      );
    }
  }

  result.why.cards = mapArray(isPlainObject(raw.why) ? raw.why.cards : [], {
    keys: ["title", "body"],
    max: 6,
  });

  return result;
};

module.exports = { DEFAULT_SETTINGS, defaults: DEFAULT_SETTINGS, withDefaults };
