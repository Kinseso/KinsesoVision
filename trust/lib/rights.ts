// Match normalised captions and known media identifiers without fetching external links.
export function keys(caption: string, premium: string, link: string) {
  const values = new Set<string>();
  for (const raw of [caption, premium]) {
    if (!raw) continue;
    const plain = raw
      .normalize("NFKC")
      .toLowerCase()
      .replace(/[\p{Cf}\s\p{P}]+/gu, "");
    if (plain) values.add("text:" + plain);
  }
  for (const raw of [
    link,
    ...((caption + " " + premium).match(/https?:\/\/[^\s]+/gi) || []),
  ]) {
    if (!raw) continue;
    try {
      const u = new URL(raw),
        host = u.hostname.replace(/^(www|m|mobile)\./, "");
      const path = u.pathname.replace(/\/+$/, ""),
        parts = path.split("/");
      const video =
        host === "youtu.be"
          ? parts[1]
          : host === "youtube.com"
            ? u.searchParams.get("v") ||
              (["shorts", "embed", "live"].includes(parts[1]) ? parts[2] : "")
            : "";
      if (video) values.add("youtube:" + video);
      else if (
        host === "instagram.com" &&
        ["p", "reel", "reels", "tv"].includes(parts[1]) &&
        parts[2]
      )
        values.add("instagram:" + parts[2]);
      else if (host === "tiktok.com" && parts[2] === "video" && parts[3])
        values.add("tiktok:" + parts[3]);
      else if (path || u.searchParams.has("id") || u.searchParams.has("v"))
        values.add(
          "url:" +
            host +
            path +
            "|" +
            (u.searchParams.get("id") || u.searchParams.get("v") || ""),
        );
    } catch {
      /* Plain text can contain incomplete links. */
    }
  }
  return [...values];
}
