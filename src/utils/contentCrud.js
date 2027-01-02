const mongoose = require("mongoose");
const { isObjectId } = require("./validators");

// Shared admin CRUD for reviews, faqs and notices
const createCrud = ({
  Model,
  label,
  singular,
  plural,
  editableFields,
  sort,
  toDto,
  extraValidate,
}) => {
  const pickFields = (body) => {
    const data = {};
    for (const field of editableFields) {
      if (body[field] !== undefined) {
        data[field] =
          typeof body[field] === "string" ? body[field].trim() : body[field];
      }
    }
    return data;
  };

  const list = async (req, res) => {
    try {
      const docs = await Model.find().sort(sort).lean();
      res.json({ [plural]: docs.map(toDto) });
    } catch (error) {
      console.error(`List ${plural} error:`, error);
      res.status(500).json({ message: "Something went wrong" });
    }
  };

  const create = async (req, res) => {
    try {
      const data = pickFields(req.body || {});
      const message = extraValidate && extraValidate(data, true);
      if (message) return res.status(400).json({ message });

      const doc = await Model.create(data);
      res.status(201).json({ [singular]: toDto(doc) });
    } catch (error) {
      if (error.name === "ValidationError") {
        return res.status(400).json({ message: error.message });
      }
      console.error(`Create ${singular} error:`, error);
      res.status(500).json({ message: "Something went wrong" });
    }
  };

  const update = async (req, res) => {
    try {
      const { id } = req.params;
      if (!isObjectId(id)) {
        return res.status(404).json({ message: `${label} not found` });
      }

      const data = pickFields(req.body || {});
      const message = extraValidate && extraValidate(data, false);
      if (message) return res.status(400).json({ message });
      if (Object.keys(data).length === 0) {
        return res.status(400).json({ message: "No valid fields to update" });
      }

      const doc = await Model.findByIdAndUpdate(
        id,
        { $set: data },
        { returnDocument: "after", runValidators: true }
      ).lean();
      if (!doc) {
        return res.status(404).json({ message: `${label} not found` });
      }

      res.json({ [singular]: toDto(doc) });
    } catch (error) {
      if (error.name === "ValidationError") {
        return res.status(400).json({ message: error.message });
      }
      console.error(`Update ${singular} error:`, error);
      res.status(500).json({ message: "Something went wrong" });
    }
  };

  const remove = async (req, res) => {
    try {
      const { id } = req.params;
      if (!isObjectId(id)) {
        return res.status(404).json({ message: `${label} not found` });
      }

      const doc = await Model.findByIdAndDelete(id);
      if (!doc) {
        return res.status(404).json({ message: `${label} not found` });
      }

      res.json({ message: `${label} deleted` });
    } catch (error) {
      console.error(`Delete ${singular} error:`, error);
      res.status(500).json({ message: "Something went wrong" });
    }
  };

  return { list, create, update, remove };
};

module.exports = { createCrud };
