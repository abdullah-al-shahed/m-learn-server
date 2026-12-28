const Notice = require("../models/Notice");
const { noticeDto } = require("../utils/contentDto");
const { createCrud } = require("../utils/contentCrud");

module.exports = createCrud({
  Model: Notice,
  label: "Notice",
  singular: "notice",
  plural: "notices",
  editableFields: ["title", "body", "isImportant", "isVisible"],
  sort: { createdAt: -1 },
  toDto: noticeDto,
});
