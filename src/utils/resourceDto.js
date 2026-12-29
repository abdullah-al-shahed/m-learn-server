const toIso = (value) => (value ? new Date(value).toISOString() : null);

const resourceDto = (doc) => ({
  id: String(doc._id),
  title: doc.title,
  description: doc.description || "",
  category: doc.category,
  subject: doc.subject || "",
  url: doc.url,
  createdAt: toIso(doc.createdAt),
});

const adminResourceDto = (doc) => ({
  ...resourceDto(doc),
  isPublished: Boolean(doc.isPublished),
  isSample: Boolean(doc.isSample),
  updatedAt: toIso(doc.updatedAt),
});

module.exports = { resourceDto, adminResourceDto };
