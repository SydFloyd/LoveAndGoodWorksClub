export async function loadPdfReader() {
  const reader = await import("pdfjs-dist");
  reader.GlobalWorkerOptions.workerSrc = new URL(
    "pdfjs-dist/build/pdf.worker.min.mjs",
    import.meta.url,
  ).toString();
  return reader;
}
