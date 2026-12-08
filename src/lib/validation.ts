import { z } from "zod";

export const prayerRequestSchema = z
  .object({
    requesterName: z.string().trim().max(120).refine((value) => !value.includes("\0")).optional(),
    requesterEmail: z.string().trim().email().max(180).optional().or(z.literal("")),
    requestText: z.string().trim().min(10).max(5000).refine((value) => !value.includes("\0")),
  })
  .transform((value) => ({
    requesterName: value.requesterName?.trim() || null,
    requesterEmail: value.requesterEmail?.trim() || null,
    requestText: value.requestText.trim(),
  }));

export function isWebUrl(value: string) {
  const url = URL.parse(value);
  return url?.protocol === "https:" || url?.protocol === "http:";
}

export function prayerReviewRedirect(returnTo: string, key: "error" | "updated", value: string) {
  const path = "/admin/prayer";
  const query = new URLSearchParams(
    returnTo.startsWith(`${path}?`) ? returnTo.slice(path.length + 1) : "",
  );
  query.set(key, value);
  return `${path}?${query}`;
}

export const adminResourceSchema = z.object({
  category: z.enum(["BOOK", "ARTICLE", "TOOL"]),
  title: z.string().trim().min(2).max(200),
  url: z.string().trim().max(500).refine(isWebUrl),
  description: z.string().trim().max(2000).optional(),
});
