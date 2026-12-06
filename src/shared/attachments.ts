import type { Attachment } from "./types";

export const textWithFiles = (text: string, atts: Attachment[]) =>
  [text,
    ...atts.filter((a) => a.kind === "text").map((a) => `\n\n<file name="${a.name}">\n${a.data}\n</file>`),
    ...atts.filter((a) => a.kind === "video" || a.kind === "audio").map((a) => `\n\n[Allegato ${a.kind}: ${a.name} — contenuto multimediale, non inviato al modello]`),
  ].join("");
