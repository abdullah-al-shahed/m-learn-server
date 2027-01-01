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

module.exports = { getConfig, isConfigured, signParams, destroy };
