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
  if (!isConfigured() || typeof url !== "string" || !url.trim()) return null;
  const { cloudName } = getConfig();
  try {
    const parsed = new URL(url);
    if (
      parsed.protocol !== "https:" ||
      parsed.hostname !== "res.cloudinary.com" ||
      !cloudName ||
      !parsed.pathname.includes(`/${cloudName}/`)
    ) {
      return null;
    }
  } catch {
    return null;
  }
  const publicId = publicIdFromUrl(url);
  if (!publicId) return null;
  try {
    return await destroy(publicId);
  } catch {
    return null;
  }
};

// Best-effort batch deletion via the Admin/Upload API, in chunks of 100.
// Never throws; skipping means no Cloudinary config or no public IDs.
const destroyManyByPublicIds = async (publicIds) => {
  const ids = Array.from(
    new Set(
      (Array.isArray(publicIds) ? publicIds : [])
        .map((id) => (typeof id === "string" ? id.trim() : ""))
        .filter(Boolean)
    )
  );
  if (!isConfigured() || ids.length === 0) {
    return { deleted: 0, failed: 0, skipped: true };
  }

  let deleted = 0;
  let failed = 0;
  const chunkSize = 100;

  for (let i = 0; i < ids.length; i += chunkSize) {
    const chunk = ids.slice(i, i + chunkSize);
    try {
      const result = await getClient().api.delete_resources(chunk, {
        invalidate: true,
      });
      const deletedMap = result && result.deleted ? result.deleted : {};
      for (const id of chunk) {
        if (deletedMap[id] === "deleted") deleted += 1;
        else failed += 1;
      }
    } catch {
      failed += chunk.length;
    }
  }

  return { deleted, failed };
};

module.exports = {
  getConfig,
  isConfigured,
  signParams,
  destroy,
  publicIdFromUrl,
  destroyByUrl,
  destroyManyByPublicIds,
};
