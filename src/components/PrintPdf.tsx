"use client";

import { useEffect, useRef, useState } from "react";
import { loadPdfReader } from "@/lib/pdf-reader";
import type { PDFDocumentLoadingTask } from "pdfjs-dist";

export function PrintPdf({ url, preview = false }: { url: string; preview?: boolean }) {
  const sheets = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  useEffect(() => {
    const container = sheets.current!;
    let stopped = false;
    let task: PDFDocumentLoadingTask | undefined;
    async function prepare() {
      const pdfjs = await loadPdfReader();
      if (stopped) return;
      task = pdfjs.getDocument({ url });
      const documentPdf = await task.promise;
      for (let i = 1; i <= documentPdf.numPages; i++) {
        if (stopped) return;
        const page = await documentPdf.getPage(i);
        const original = page.getViewport({ scale: 1 });
        const viewport = page.getViewport({
          scale: Math.min(2.5, 3200 / Math.max(original.width, original.height)),
        });
        const sheet = document.createElement("div");
        if (!preview) {
          const style = document.createElement("style");
          style.textContent = `@page prayer${i} { size: ${original.width}pt ${original.height}pt; margin: 0; }`;
          sheet.style.page = `prayer${i}`;
          sheet.append(style);
        }
        const canvas = document.createElement("canvas");
        canvas.width = Math.ceil(viewport.width);
        canvas.height = Math.ceil(viewport.height);
        canvas.setAttribute("aria-label", `PDF page ${i} of ${documentPdf.numPages}`);
        await page.render({ canvas, viewport }).promise;
        if (stopped) return;
        sheet.append(canvas);
        container.append(sheet);
        page.cleanup();
      }
      if (!stopped) setStatus("ready");
    }
    prepare().catch(() => {
      if (!stopped) setStatus("error");
    });
    return () => {
      stopped = true;
      void task?.destroy();
      container.replaceChildren();
    };
  }, [url, preview]);
  const message =
    status === "loading"
      ? "Preparing pages…"
      : status === "error"
        ? "The preview is unavailable. Open or download the original PDF."
        : "";
  if (preview) {
    return (
      <div aria-label="Prayer list PDF" role="region" tabIndex={0} className="embedded-list">
        <span role="status">{message}</span>
        <div className="pdf-sheets" ref={sheets} />
      </div>
    );
  }
  return (
    <>
      <div className="print-tools action-row">
        <button
          className="button-primary"
          disabled={status !== "ready"}
          onClick={() => window.print()}
        >
          Print original PDF
        </button>
        <a className="button-outline" href={url + "?download"} download>
          Download PDF
        </a>
        <span role="status">{message}</span>
      </div>
      <div className="pdf-sheets" ref={sheets} />
    </>
  );
}
