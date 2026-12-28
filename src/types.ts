import { z } from "zod";

export const CategoryEnum = z.enum([
  "it",
  "it_hardware",
  "software_dev",
  "security",
  "ai",
  "ai_dev_tools",
]);

export type Category = z.infer<typeof CategoryEnum>;

export interface RawNewsItem {
  category: Category;
  source: string;
  title: string;
  url: string;
  publishedAt: string;
  snippet: string;
}

export interface MarketSnapshot {
  symbol: string;
  label: string;
  priceText: string;
  change24h?: string;
  asOfBkk: string;
}

export const SummarizedNewsSchema = z.object({
  category: CategoryEnum,
  title_th: z.string(),
  summary_th: z.string(),
  why_it_matters_th: z.string(),
  source_url: z.string().url(),
});

export const DigestOutputSchema = z.object({
  items: z.array(SummarizedNewsSchema),
});

export type DigestOutput = z.infer<typeof DigestOutputSchema>;
