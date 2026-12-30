import { z } from "zod";

export const CategoryEnum = z.enum([
  "it",
  "it_hardware",
  "software_dev",
  "security",
  "ai",
  "ai_dev_tools",
  "economy",
  "stocks",
  "crypto",
  "world",
  "startup",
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
  /** Every input URL that covers this same story (merged from many sources). */
  source_urls: z.array(z.string().url()).min(1),
});

export const DigestOutputSchema = z.object({
  /** 2-3 sentence overview of the whole day. */
  overview_th: z.string().default(""),
  items: z.array(SummarizedNewsSchema),
});

export type DigestOutput = z.infer<typeof DigestOutputSchema>;
