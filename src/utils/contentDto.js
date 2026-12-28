// Shapes returned by public and admin content endpoints
const toIso = (value) => (value ? new Date(value).toISOString() : null);

const reviewDto = (doc) => ({
  _id: String(doc._id),
  name: doc.name,
  role: doc.role || "",
  text: doc.text,
  rating: doc.rating,
  type: doc.type,
  isVisible: doc.isVisible,
  order: doc.order,
  createdAt: toIso(doc.createdAt),
});

const faqDto = (doc) => ({
  _id: String(doc._id),
  question: doc.question,
  answer: doc.answer,
  isVisible: doc.isVisible,
  order: doc.order,
  createdAt: toIso(doc.createdAt),
});

const noticeDto = (doc) => ({
  _id: String(doc._id),
  title: doc.title,
  body: doc.body || "",
  isImportant: doc.isImportant,
  isVisible: doc.isVisible,
  createdAt: toIso(doc.createdAt),
});

module.exports = { reviewDto, faqDto, noticeDto };
