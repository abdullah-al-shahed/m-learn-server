const Faq = require("../models/Faq");
const { faqDto } = require("../utils/contentDto");
const { createCrud } = require("../utils/contentCrud");

module.exports = createCrud({
  Model: Faq,
  label: "Faq",
  singular: "faq",
  plural: "faqs",
  editableFields: ["question", "answer", "isVisible", "order"],
  sort: { order: 1, createdAt: -1 },
  toDto: faqDto,
});
