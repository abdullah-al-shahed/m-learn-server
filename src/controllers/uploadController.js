const { getConfig, isConfigured, signParams } = require("../config/cloudinary");

const PURPOSES = {
  course: "courses",
  site: "site",
};

const buildSignResponse = (folder) => {
  const config = getConfig();
  const timestamp = Math.floor(Date.now() / 1000);
  const params = {
    folder,
    timestamp,
    allowed_formats: "jpg,jpeg,png,webp",
  };
  const signature = signParams(params);

  return {
    cloudName: config.cloudName,
    apiKey: config.apiKey,
    uploadUrl: `https://api.cloudinary.com/v1_1/${config.cloudName}/image/upload`,
    params: {
      ...params,
      signature,
    },
  };
};

const ensureCloudinary = (res) => {
  if (!isConfigured()) {
    res.status(503).json({ message: "Photo upload is not configured" });
    return null;
  }
  return getConfig();
};

// Admin: sign a direct browser upload for course/site images
const signAdminUpload = async (req, res) => {
  try {
    const config = ensureCloudinary(res);
    if (!config) return;

    const { purpose } = req.body || {};
    if (typeof purpose !== "string" || !PURPOSES[purpose]) {
      return res.status(400).json({ message: "Invalid upload purpose" });
    }

    const folder = `${config.folder}/${PURPOSES[purpose]}`;
    res.json(buildSignResponse(folder));
  } catch (error) {
    console.error("Sign admin upload error:", error);
    res.status(500).json({ message: "Something went wrong" });
  }
};

// Signed-in user: sign a direct browser upload for own profile photo
const signProfilePhotoUpload = async (req, res) => {
  try {
    const config = ensureCloudinary(res);
    if (!config) return;

    const folder = `${config.folder}/profiles/${req.user._id}`;
    res.json(buildSignResponse(folder));
  } catch (error) {
    console.error("Sign profile photo upload error:", error);
    res.status(500).json({ message: "Something went wrong" });
  }
};

module.exports = { signAdminUpload, signProfilePhotoUpload, buildSignResponse };
