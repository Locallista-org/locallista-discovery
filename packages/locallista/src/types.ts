/**
 * Result types, written from the outputSchema that the Locallista MCP server
 * publishes for each tool (read from a live tools/list).
 *
 * Business results are deliberately limited to what a signed-out visitor sees:
 * name, service, category, areas, languages, score, review count, one quote
 * sentence and the Locallista page URL.
 */

export interface Market {
  /** Market code, for example "lis". Send this as `market`. */
  code: string;
  name: string;
  /** The market's page on www.locallista.com. */
  url: string;
}

export interface MarketRef {
  iso: string;
  name: string;
}

export interface Quote {
  text: string;
  bold: string[];
  source: 'review' | 'service';
}

export interface Business {
  name: string;
  service: string | null;
  category: string | null;
  /** 0 to 10, or null when there is no score yet. */
  score: number | null;
  reviewCount: number;
  areas: string[];
  languages: string[];
  quote: Quote | null;
  /** The business's page on www.locallista.com. */
  url: string;
}

export interface Job {
  id: string;
  kind: 'service' | 'category';
  label: string;
  categorySlug: string;
  serviceSlug?: string;
  categories: string[];
}

export interface JobChoice {
  job: string;
  label: string;
  categories: string[];
  aliases: string[];
}

export interface ApiErrorBody {
  code: string;
  message: string;
}

export interface MarketInfo {
  iso: string;
  name: string;
  country: string;
  status: 'live' | 'soon';
}

export type SearchStatus =
  | 'found'
  | 'choose'
  | 'no_match'
  | 'unknown_job'
  | 'no_businesses'
  | 'unknown_market'
  | 'city_needed'
  | 'unavailable'
  | 'error';

export interface SearchBusinessesInput {
  /** What the person needs, in their own words. Any language. */
  need?: string;
  /** Market code ("lis") or city name. */
  market?: string;
  /** A job id from a "choose" answer or from listJobs(). */
  job?: string;
  /** A language the professional must speak, a name or a code. */
  language?: string;
}

export interface SearchBusinessesResult {
  status: SearchStatus;
  market?: MarketRef | string;
  job?: Job | string;
  businesses?: Business[];
  totalListed?: number;
  more?: boolean;
  extraWords?: string[];
  language?: string | null;
  unknownLanguage?: string | null;
  prompt?: string;
  choices?: JobChoice[];
  noMatch?: string;
  markets?: MarketInfo[];
  reason?: string;
  temporary?: boolean;
  error?: ApiErrorBody;
}

export type ListJobsStatus =
  | 'sectors'
  | 'categories'
  | 'jobs'
  | 'not_found'
  | 'unknown_market'
  | 'city_needed'
  | 'unavailable'
  | 'error';

export interface ListJobsInput {
  market?: string;
  /** A sector slug from an earlier answer. */
  sector?: string;
  /** A category slug from an earlier answer. Wins over `sector`. */
  category?: string;
}

export interface ListJobsResult {
  status: ListJobsStatus;
  market?: MarketRef | string;
  sectors?: { name: string; slug: string; categories: number }[];
  sector?: { name: string; slug: string };
  categories?: { name: string; slug: string; jobs: number }[];
  category?: { name: string; slug: string };
  jobs?: { job: string; name: string; group: string | null; aliases: string[] }[];
  more?: number;
  what?: 'sector' | 'category';
  asked?: string;
  markets?: MarketInfo[];
  reason?: string;
  error?: ApiErrorBody;
}

export type SearchContentStatus =
  | 'found'
  | 'no_results'
  | 'invalid_query'
  | 'unknown_market'
  | 'unknown_language'
  | 'unavailable'
  | 'error';

export interface SearchContentInput {
  /** The question, in any language. Sent to the server as `query`. */
  question: string;
  market?: string;
  language?: string;
  /** 1 to 10 passages. */
  limit?: number;
}

export interface ContentPassage {
  passage: string;
  title: string;
  url: string;
  market: string | null;
  language: string;
  section?: string;
}

export interface SearchContentResult {
  status: SearchContentStatus;
  query?: string;
  market?: string | null;
  language?: string | null;
  results?: ContentPassage[];
  partial?: boolean;
  markets?: string[];
  message?: string;
  reason?: string;
  temporary?: boolean;
  error?: ApiErrorBody;
}
