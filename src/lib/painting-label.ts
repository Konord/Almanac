/*
 * A painting's museum label, read from its file name (2026-12-23). The art
 * folder names its files "Artist - Title (year).jpg": the artist is before
 * the first " - ", the year is in brackets at the end (1872, 1885-1886,
 * c. 1625, early 1480s) and may be left out. A file that doesn't follow the
 * pattern shows its whole name as the title.
 */

export type PaintingLabel = { title: string; artist: string | null; year: string | null };

/** The label for a picture's path inside the art folder (General/Monet - The Magpie (1868-1869).jpg). */
export function paintingLabel(file: string): PaintingLabel {
  const base = (file.split("/").pop() ?? file).replace(/\.[A-Za-z0-9]+$/, "").trim();
  let rest = base;
  let year: string | null = null;
  const y = /\s*\(([^()]*\d[^()]*)\)$/.exec(rest);
  if (y) {
    year = y[1].trim().replace(/(\d)-(\d)/g, "$1–$2");
    rest = rest.slice(0, y.index).trim();
  }
  const dash = rest.indexOf(" - ");
  if (dash > 0) {
    // Two painters (the "&" can't go in a file name, so they're two spaces apart).
    const artist = rest.slice(0, dash).trim().replace(/\s{2,}/g, " and ");
    // A title can have its own " - " (a book, then the plate): show it as an en dash.
    const title = rest.slice(dash + 3).trim().replace(/ - /g, " – ");
    if (artist && title) return { title, artist, year };
  }
  return { title: rest || base, artist: null, year };
}

/**
 * The story beside a painting: the text file with the same name
 * ("…(1868-1869).txt"), split into paragraphs at blank lines. Exported
 * for tests; the server reads the file.
 */
export function storyParagraphs(text: string): string[] {
  return text
    .replace(/^\uFEFF/, "")
    .replace(/\r\n?/g, "\n")
    .split(/\n\s*\n/)
    .map((p) => p.replace(/\s*\n\s*/g, " ").trim())
    .filter(Boolean);
}

/** The story file's path for a picture's path. */
export function storyFile(file: string): string {
  return file.replace(/\.[A-Za-z0-9]+$/, "") + ".txt";
}
