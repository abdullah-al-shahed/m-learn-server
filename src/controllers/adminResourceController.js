const mongoose = require("mongoose");
const Resource = require("../models/Resource");
const { adminResourceDto } = require("../utils/resourceDto");

const EDITABLE_FIELDS = ["title", "description", "category", "subject", "url", "isPublished"];

const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const validateHttpUrl = (value) => {
  try {
    const parsed = new URL(String(value || "").trim());
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch (error) {
    return false;
  }
};

const pickFields = (body) => {
  const data = {};
  for (const field of EDITABLE_FIELDS) {
    if (body[field] !== undefined) {
      data[field] = typeof body[field] === "string" ? body[field].trim() : body[field];
    }
  }
  return data;
};

const validateData = (data, isCreate) => {
  if (isCreate) {
    if (!data.title) return "Title is required";
    if (!data.category) return "Category is required";
    if (!data.url) return "URL is required";
  }

  if (data.title !== undefined) {
    if (typeof data.title !== "string" || data.title.trim().length < 2 || data.title.trim().length > 120) {
      return "Title must be between 2 and 120 characters";
    }
  }

  if (data.description !== undefined) {
    if (typeof data.description !== "string" || data.description.length > 300) {
      return "Description must be at most 300 characters";
    }
  }

  if (data.subject !== undefined) {
    if (typeof data.subject !== "string" || data.subject.length > 60) {
      return "Subject must be at most 60 characters";
    }
  }

  if (data.category !== undefined) {
    if (!["book", "question_paper", "note", "other"].includes(data.category)) {
      return "Category must be one of: book, question_paper, note, other";
    }
  }

  if (data.url !== undefined) {
    if (typeof data.url !== "string" || !validateHttpUrl(data.url)) {
      return "URL must be a valid http(s) link";
    }
  }

  if (data.isPublished !== undefined && typeof data.isPublished !== "boolean") {
    return "isPublished must be a boolean";
  }

  return null;
};

const listResources = async (req, res) => {
  try {
    const filter = {};

    if (req.query.category) {
      filter.category = String(req.query.category);
    }

    const search = String(req.query.search || "").trim();
    if (search) {
      const regex = new RegExp(escapeRegex(search), "i");
      filter.$or = [{ title: regex }, { subject: regex }];
    }

    const resources = await Resource.find(filter).sort({ createdAt: -1 }).lean();
    res.json({ count: resources.length, resources: resources.map(adminResourceDto) });
  } catch (error) {
    console.error("List admin resources error:", error);
    res.status(500).json({ message: "Something went wrong" });
  }
};

const createResource = async (req, res) => {
  try {
    const data = pickFields(req.body || {});
    const message = validateData(data, true);
    if (message) return res.status(400).json({ message });

    const resource = await Resource.create(data);
    res.status(201).json({ resource: adminResourceDto(resource) });
  } catch (error) {
    if (error.name === "ValidationError") {
      return res.status(400).json({ message: error.message });
    }
    console.error("Create resource error:", error);
    res.status(500).json({ message: "Something went wrong" });
  }
};

const updateResource = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ message: "Invalid resource id" });
    }

    const data = pickFields(req.body || {});
    const message = validateData(data, false);
    if (message) return res.status(400).json({ message });
    if (Object.keys(data).length === 0) {
      return res.status(400).json({ message: "No valid fields to update" });
    }

    const resource = await Resource.findByIdAndUpdate(
      id,
      { $set: data },
      { new: true, runValidators: true }
    ).lean();

    if (!resource) {
      return res.status(404).json({ message: "Resource not found" });
    }

    res.json({ resource: adminResourceDto(resource) });
  } catch (error) {
    if (error.name === "ValidationError") {
      return res.status(400).json({ message: error.message });
    }
    console.error("Update resource error:", error);
    res.status(500).json({ message: "Something went wrong" });
  }
};

const deleteResource = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ message: "Invalid resource id" });
    }

    const resource = await Resource.findByIdAndDelete(id);
    if (!resource) {
      return res.status(404).json({ message: "Resource not found" });
    }

    res.json({ message: "Resource deleted" });
  } catch (error) {
    console.error("Delete resource error:", error);
    res.status(500).json({ message: "Something went wrong" });
  }
};

module.exports = { listResources, createResource, updateResource, deleteResource };
