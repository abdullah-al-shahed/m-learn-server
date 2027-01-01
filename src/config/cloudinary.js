const cloudinary = require("cloudinary").v2;

const getConfig = () => {
  const cloudName = String(process.env.CLOUDINARY_CLOUD_NAME || "").trim();
  const apiKey = String(process.env.CLOUDINARY_API_KEY || "").trim();
  const apiSecret = String(process.env.CLOUDINARY_API_SECRET || "").trim();
  const folder = String(process.env.CLOUDINARY_FOLDER || "mla").trim() || "mla";

  return { cloudName, apiKey, apiSecret, folder };
};

const isConfigured = () => {
  const { cloudName, apiKey, apiSecret } = getConfig();
  return Boolean(cloudName && apiKey && apiSecret);
};

const getClient = () => {
  const { cloudName, apiKey, apiSecret } = getConfig();
  cloudinary.config({
    cloud_name: cloudName,
    api_key: apiKey,
    api_secret: apiSecret,
    secure: true,
  });
  return cloudinary;
};

const signParams = (paramsToSign) => {
  const { apiSecret } = getConfig();
  return getClient().utils.api_sign_request(paramsToSign, apiSecret);
};

const destroy = async (publicId) => {
  return getClient().uploader.destroy(publicId, { invalidate: true });
};

const publicIdFromUrl = (value) => {
  if (typeof value !== "string" || !value.trim()) return null;
  try {
    const parsed = new URL(value);
    if (parsed.protocol !== "https:" || parsed.hostname !== "res.cloudinary.com") {
      return null;
    }
    const marker = "/upload/";
    const idx = parsed.pathname.indexOf(marker);
    if (idx === -1) return null;
    let rest = parsed.pathname.slice(idx + marker.length);
    // strip version segment like v123456/
    rest = rest.replace(/^v\d+\//, "");
    // strip file extension
    rest = rest.replace(/\.[^./]+$/, "");
    return rest || null;
  } catch {
    return null;
  }
};

const destroyByUrl = async (url) => {
  const publicId = publicIdFromUrl(url);
  if (!publicId) return null;
  try {
    return await destroy(publicId);
  } catch {
    return null;
  }
};

module.exports = { getConfig, isConfigured, signParams, destroy, publicIdFromUrl, destroyByUrl };
