const Review = require("../models/Review");
const { reviewDto } = require("../utils/contentDto");
const { createCrud } = require("../utils/contentCrud");

const validateReview = (data) => {
  if (data.rating !== undefined) {
    const rating = Number(data.rating);
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      return "Rating must be an integer between 1 and 5";
    }
    data.rating = rating;
  }
  return null;
};

module.exports = createCrud({
  Model: Review,
  label: "Review",
  singular: "review",
  plural: "reviews",
  editableFields: ["name", "role", "text", "rating", "type", "isVisible", "order"],
  sort: { order: 1, createdAt: -1 },
  toDto: reviewDto,
  extraValidate: validateReview,
});
