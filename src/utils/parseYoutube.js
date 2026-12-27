const ID_PATTERN = /^[A-Za-z0-9_-]{11}$/;

// Accepts a YouTube link (watch, youtu.be, embed, shorts) or a plain 11-character ID.
// Returns the ID, or null if it isn't a valid YouTube reference.
const extractYoutubeId = (input) => {
  if (typeof input !== "string") return null;
  const value = input.trim();
  if (ID_PATTERN.test(value)) return value;

  try {
    const url = new URL(value.startsWith("http") ? value : `https://${value}`);
    const host = url.hostname.replace(/^(www|m)\./, "");
    let id = null;

    if (host === "youtu.be") {
      id = url.pathname.slice(1).split("/")[0];
    } else if (host.endsWith("youtube.com") || host.endsWith("youtube-nocookie.com")) {
      if (url.pathname === "/watch") {
        id = url.searchParams.get("v");
      } else {
        const match = url.pathname.match(/^\/(embed|shorts|live|v)\/([^/?]+)/);
        if (match) id = match[2];
      }
    }

    return id && ID_PATTERN.test(id) ? id : null;
  } catch {
    return null;
  }
};

module.exports = { extractYoutubeId };