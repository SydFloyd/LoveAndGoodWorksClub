export const maxPrayerPdfBytes = 3 * 1024 * 1024;

export function isPrayerPdf(bytes: Uint8Array) {
  if (bytes.byteLength < 9 || bytes.byteLength > maxPrayerPdfBytes) return false;
  const header = String.fromCharCode(...bytes.subarray(0, 9));
  return /^%PDF-(?:1\.[0-7]|2\.0)[\r\n]$/.test(header);
}
