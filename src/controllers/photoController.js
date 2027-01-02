const mongoose = require("mongoose");
const Attempt = require("../models/Attempt");
const Exam = require("../models/Exam");
const { finalizeIfExpired } = require("../utils/attemptFinalize");
const { getConfig, isConfigured, signParams, destroy, publicIdFromUrl } = require("../config/cloudinary");
const { isObjectId } = require("../utils/validators");

const MAX_BYTES = 15 * 1024 * 1024;
const UNSAFE_PUBLIC_ID_CHARS = /[\\?#]/;

const toPublicPhoto = (photo) => ({
  url: photo.url,
  publicId: photo.publicId,
  width: photo.width,
  height: photo.height,
  bytes: photo.bytes,
  addedAt: photo.addedAt,
});

const getOwnedWritableAttempt = async (req, res) => {
  const { attemptId } = req.params;
  if (!isObjectId(attemptId)) {
    res.status(404).json({ message: "Attempt not found" });
    return null;
  }

  let attempt = await Attempt.findOne({ _id: attemptId, student: req.user._id });
  if (!attempt) {
    res.status(404).json({ message: "Attempt not found" });
    return null;
  }

  // Closes the attempt first if the deadline (plus grace) has passed
  attempt = await finalizeIfExpired(attempt);

  if (attempt.status !== "in_progress") {
    res.status(400).json({ message: "This attempt is already submitted" });
    return null;
  }

  const exam = await Exam.findById(attempt.exam).select("kind maxPhotos");
  if (!exam || exam.kind !== "written") {
    res.status(400).json({ message: "This exam does not accept photos" });
    return null;
  }

  return { attempt, exam };
};

const ensureCloudinary = (res) => {
  if (!isConfigured()) {
    res.status(503).json({ message: "Photo upload is not configured" });
    return null;
  }
  return getConfig();
};

const signPhotoUpload = async (req, res) => {
  try {
    const config = ensureCloudinary(res);
    if (!config) return;

    const context = await getOwnedWritableAttempt(req, res);
    if (!context) return;
    const { attempt, exam } = context;

    const maxPhotos = exam.maxPhotos || 10;
    if ((attempt.photos || []).length >= maxPhotos) {
      return res.status(400).json({ message: "Photo limit reached" });
    }

    const timestamp = Math.floor(Date.now() / 1000);
    const folder = `${config.folder}/answers/${attempt._id}`;
    const params = {
      folder,
      timestamp,
      allowed_formats: "jpg,jpeg,png,webp",
    };
    const signature = signParams(params);

    res.json({
      cloudName: config.cloudName,
      apiKey: config.apiKey,
      uploadUrl: `https://api.cloudinary.com/v1_1/${config.cloudName}/image/upload`,
      params: {
        ...params,
        signature,
      },
    });
  } catch (error) {
    console.error("Sign photo upload error:", error);
    res.status(500).json({ message: "Something went wrong" });
  }
};

const registerPhoto = async (req, res) => {
  try {
    const config = ensureCloudinary(res);
    if (!config) return;

    const context = await getOwnedWritableAttempt(req, res);
    if (!context) return;
    const { attempt, exam } = context;

    const maxPhotos = exam.maxPhotos || 10;
    if ((attempt.photos || []).length >= maxPhotos) {
      return res.status(400).json({ message: "Photo limit reached" });
    }

    const { publicId, url, width, height, bytes } = req.body || {};
    if (typeof publicId !== "string" || !publicId.trim()) {
      return res.status(400).json({ message: "publicId is required" });
    }
    if (typeof url !== "string" || !url.trim()) {
      return res.status(400).json({ message: "url is required" });
    }

    const folder = `${config.folder}/answers/${attempt._id}`;
    const cleanPublicId = publicId.trim();
    if (
      cleanPublicId.includes("..") ||
      UNSAFE_PUBLIC_ID_CHARS.test(cleanPublicId) ||
      !cleanPublicId.startsWith(`${folder}/`)
    ) {
      return res.status(400).json({ message: "Invalid photo publicId" });
    }

    const cleanUrl = url.trim();
    let parsed;
    try {
      parsed = new URL(cleanUrl);
    } catch {
      return res.status(400).json({ message: "Invalid photo url" });
    }
    if (parsed.protocol !== "https:" || parsed.hostname !== "res.cloudinary.com") {
      return res.status(400).json({ message: "Invalid photo url" });
    }
    const hasCloudName = parsed.pathname.includes(`/${config.cloudName}/`);
    if (!hasCloudName || publicIdFromUrl(cleanUrl) !== cleanPublicId) {
      return res.status(400).json({ message: "Invalid photo url" });
    }

    const size = typeof bytes === "number" ? bytes : Number(bytes);
    if (
      bytes === undefined ||
      bytes === null ||
      bytes === "" ||
      typeof bytes === "boolean" ||
      !Number.isFinite(size) ||
      size <= 0 ||
      size > MAX_BYTES
    ) {
      return res.status(400).json({ message: "Invalid photo data" });
    }

    if ((attempt.photos || []).some((p) => p.publicId === cleanPublicId)) {
      return res.status(400).json({ message: "Photo already added" });
    }

    const photo = {
      url: cleanUrl,
      publicId: cleanPublicId,
      width: Number.isFinite(Number(width)) ? Number(width) : undefined,
      height: Number.isFinite(Number(height)) ? Number(height) : undefined,
      bytes: size,
      addedAt: new Date(),
    };

    const updated = await Attempt.findOneAndUpdate(
      {
        _id: attempt._id,
        student: req.user._id,
        status: "in_progress",
        "photos.publicId": { $ne: cleanPublicId },
        [`photos.${maxPhotos - 1}`]: { $exists: false },
      },
      { $push: { photos: photo } },
      { returnDocument: "after" }
    );

    if (!updated) {
      const fresh = await Attempt.findOne({ _id: attempt._id, student: req.user._id });
      if (!fresh) return res.status(404).json({ message: "Attempt not found" });
      if (fresh.status !== "in_progress") {
        return res.status(400).json({ message: "This attempt is already submitted" });
      }
      if ((fresh.photos || []).some((p) => p.publicId === cleanPublicId)) {
        return res.status(400).json({ message: "Photo already added" });
      }
      if ((fresh.photos || []).length >= maxPhotos) {
        return res.status(400).json({ message: "Photo limit reached" });
      }
      return res.status(409).json({ message: "Could not add photo. Please try again." });
    }

    res.status(201).json({ photos: (updated.photos || []).map(toPublicPhoto) });
  } catch (error) {
    console.error("Register photo error:", error);
    res.status(500).json({ message: "Something went wrong" });
  }
};

const deletePhoto = async (req, res) => {
  try {
    const config = ensureCloudinary(res);
    if (!config) return;

    const context = await getOwnedWritableAttempt(req, res);
    if (!context) return;
    const { attempt } = context;

    const publicId = typeof req.query.publicId === "string" ? req.query.publicId.trim() : "";
    if (!publicId) {
      return res.status(400).json({ message: "publicId is required" });
    }

    const folder = `${config.folder}/answers/${attempt._id}`;
    if (!publicId.startsWith(`${folder}/`)) {
      return res.status(400).json({ message: "Invalid photo publicId" });
    }

    const updated = await Attempt.findOneAndUpdate(
      { _id: attempt._id, student: req.user._id, status: "in_progress" },
      { $pull: { photos: { publicId } } },
      { returnDocument: "after" }
    );

    if (!updated) {
      return res.status(404).json({ message: "Attempt not found" });
    }

    try {
      await destroy(publicId);
    } catch (error) {
      console.error("Cloudinary delete error:", error.message);
    }

    res.json({ photos: (updated.photos || []).map(toPublicPhoto) });
  } catch (error) {
    console.error("Delete photo error:", error);
    res.status(500).json({ message: "Something went wrong" });
  }
};

module.exports = { signPhotoUpload, registerPhoto, deletePhoto };
