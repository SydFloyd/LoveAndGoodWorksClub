"use client";

import { useRef, useState } from "react";
import { loadPdfReader } from "@/lib/pdf-reader";
import { isPrayerPdf, maxPrayerPdfBytes } from "@/lib/prayer-pdf";

export function PrayerListUpload() {
  const selection = useRef(0);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");

  async function readFile(file?: File) {
    const current = ++selection.current;
    setText("");
    setNotice("");
    if (!file || !file.size || file.size > maxPrayerPdfBytes) {
      setBusy(false);
      if (file) setNotice("Choose a PDF up to 3 MB.");
      return;
    }
    setBusy(true);
    try {
      const data = new Uint8Array(await file.arrayBuffer());
      if (current !== selection.current) return;
      if (!isPrayerPdf(data)) {
        setNotice("Choose a valid PDF file.");
        return;
      }
      const reader = await loadPdfReader();
      const pages: string[] = [];
      const task = reader.getDocument({ data });
      try {
        const document = await task.promise;
        for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber++) {
          if (current !== selection.current) return;
          const page = await document.getPage(pageNumber);
          const content = await page.getTextContent();
          let pageText = "";
          for (const item of content.items) {
            if ("str" in item) pageText += item.str + (item.hasEOL ? "\n" : " ");
          }
          pages.push(pageText.trim());
        }
      } finally {
        await task.destroy();
      }
      if (current !== selection.current) return;
      const reading = pages
        .join("\n\n")
        .replace(/\n[ \t]*(?=[•●▪])/g, "\n\n")
        .trim();
      setText(reading);
      setNotice(
        reading
          ? "Review the reading text before publishing."
          : "This PDF has no text layer. You can add reading text or publish the PDF as it is.",
      );
    } catch {
      if (current === selection.current)
        setNotice(
          "Text could not be extracted. You can paste reading text or publish the original PDF.",
        );
    } finally {
      if (current === selection.current) setBusy(false);
    }
  }
  return (
    <>
      <label>
        Original PDF (up to 3 MB)
        <input
          type="file"
          name="pdf"
          accept="application/pdf,.pdf"
          required
          onChange={(event) => void readFile(event.target.files?.[0])}
        />
      </label>
      <p role="status">{busy ? "Reading the PDF…" : notice}</p>
      <label>
        Reading text (optional)
        <textarea
          name="text"
          rows={8}
          maxLength={100000}
          value={text}
          readOnly={busy}
          onChange={(event) => setText(event.target.value)}
        />
      </label>
      <label className="check-row">
        <input type="checkbox" name="replace" value="yes" />
        Replace existing list for this date
      </label>
      <button className="button-primary" disabled={busy}>
        Publish for members
      </button>
    </>
  );
}
