import { z } from "zod";

export const prayerRequestSchema = z
  .object({
    requesterName: z.string().trim().max(120).optional(),
    requesterEmail: z.string().trim().email().max(180).optional().or(z.literal("")),
    requestText: z.string().trim().min(10).max(5000),
  })
  .transform((value) => ({
    requesterName: value.requesterName?.trim() || null,
    requesterEmail: value.requesterEmail?.trim() || null,
    requestText: value.requestText.trim(),
  }));

export const adminResourceSchema = z.object({
  category: z.enum(["BOOK", "ARTICLE", "TOOL"]),
  title: z.string().trim().min(2).max(200),
  url: z.string().trim().url().max(500),
  description: z.string().trim().max(2000).optional(),
});
