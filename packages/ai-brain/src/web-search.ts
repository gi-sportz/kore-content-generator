export interface WebSearchResult {
  title: string;
  url: string;
  snippet: string;
  sourceProvider: 'tavily' | 'brave' | 'exa' | 'duckduckgo';
}

export interface WebSearchResponse {
  results: WebSearchResult[];
  offline?: boolean;
  warning?: string;
}

const SEARCH_TIMEOUT_MS = 8000;
const USER_AGENT =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&');
}

export function stripHtmlToReadableText(
  html: string,
  maxChars = 6000
): { title: string; text: string } {
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = titleMatch
    ? decodeHtmlEntities(titleMatch[1]!).replace(/\s+/g, ' ').trim()
    : '';

  const cleaned = decodeHtmlEntities(
    html
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
      .replace(/<nav[\s\S]*?<\/nav>/gi, ' ')
      .replace(/<footer[\s\S]*?<\/footer>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
  )
    .replace(/\s+/g, ' ')
    .trim();

  return {
    title,
    text: cleaned.slice(0, maxChars),
  };
}

function unwrapDuckDuckGoRedirect(rawHref: string): string {
  try {
    if (rawHref.includes('uddg=')) {
      const parsed = new URL(rawHref, 'https://html.duckduckgo.com');
      const uddg = parsed.searchParams.get('uddg');
      if (uddg) {
        try {
          return decodeURIComponent(uddg);
        } catch {
          return uddg;
        }
      }
    }
  } catch {
    // Keep rawHref
  }
  return rawHref;
}

export function parseDuckDuckGoHtml(html: string, maxResults: number): WebSearchResult[] {
  const linkRegex =
    /<a\b(?=[^>]*class="[^"]*result__a[^"]*")(?=[^>]*href="([^"]+)")[^>]*>([\s\S]*?)<\/a>/gi;
  const snippetRegex = /<a[^>]*class="[^"]*result__snippet[^"]*"[^>]*>([\s\S]*?)<\/a>/gi;

  const links = [...html.matchAll(linkRegex)];
  const snippets = [...html.matchAll(snippetRegex)];
  const results: WebSearchResult[] = [];

  for (let i = 0; i < links.length && results.length < maxResults; i += 1) {
    const rawHref = decodeHtmlEntities(links[i]![1]!);
    const url = unwrapDuckDuckGoRedirect(rawHref);
    const title = decodeHtmlEntities(links[i]![2]!.replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim();
    const snippet = snippets[i]
      ? decodeHtmlEntities(snippets[i]![1]!.replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim()
      : '';

    if (url.startsWith('http') && title.length > 0) {
      results.push({
        title,
        url,
        snippet,
        sourceProvider: 'duckduckgo',
      });
    }
  }

  return results;
}

export class WebSearchService {
  private readonly env: Record<string, string | undefined>;
  private readonly fetchImpl: typeof fetch;

  constructor(options: { env?: Record<string, string | undefined>; fetchImpl?: typeof fetch } = {}) {
    this.env = options.env ?? process.env;
    this.fetchImpl = options.fetchImpl ?? fetch;
  }

  async search(query: string, maxResults = 5): Promise<WebSearchResponse> {
    const adapters: Array<() => Promise<WebSearchResult[]>> = [];

    if (this.env.TAVILY_API_KEY) {
      adapters.push(async () => {
        const res = await this.fetchImpl('https://api.tavily.com/search', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            api_key: this.env.TAVILY_API_KEY,
            query,
            max_results: maxResults,
          }),
          signal: AbortSignal.timeout(SEARCH_TIMEOUT_MS),
        });
        if (!res.ok) {
          throw new Error(`Tavily HTTP ${res.status}`);
        }
        const json = (await res.json()) as {
          results?: Array<{ title: string; url: string; content: string }>;
        };
        return (json.results ?? []).slice(0, maxResults).map((r) => ({
          title: r.title,
          url: r.url,
          snippet: r.content,
          sourceProvider: 'tavily' as const,
        }));
      });
    }

    if (this.env.BRAVE_SEARCH_API_KEY) {
      adapters.push(async () => {
        const url = `https://api.search.brave.com/res/v1/web/search?q=${encodeURIComponent(query)}&count=${maxResults}`;
        const res = await this.fetchImpl(url, {
          headers: {
            Accept: 'application/json',
            'X-Subscription-Token': this.env.BRAVE_SEARCH_API_KEY!,
          },
          signal: AbortSignal.timeout(SEARCH_TIMEOUT_MS),
        });
        if (!res.ok) {
          throw new Error(`Brave HTTP ${res.status}`);
        }
        const json = (await res.json()) as {
          web?: { results?: Array<{ title: string; url: string; description: string }> };
        };
        return (json.web?.results ?? []).slice(0, maxResults).map((r) => ({
          title: r.title,
          url: r.url,
          snippet: r.description,
          sourceProvider: 'brave' as const,
        }));
      });
    }

    if (this.env.EXA_API_KEY) {
      adapters.push(async () => {
        const res = await this.fetchImpl('https://api.exa.ai/search', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-api-key': this.env.EXA_API_KEY!,
          },
          body: JSON.stringify({ query, numResults: maxResults, contents: { text: true } }),
          signal: AbortSignal.timeout(SEARCH_TIMEOUT_MS),
        });
        if (!res.ok) {
          throw new Error(`Exa HTTP ${res.status}`);
        }
        const json = (await res.json()) as {
          results?: Array<{ title?: string; url: string; text?: string }>;
        };
        return (json.results ?? []).slice(0, maxResults).map((r) => ({
          title: r.title ?? r.url,
          url: r.url,
          snippet: (r.text ?? '').slice(0, 300),
          sourceProvider: 'exa' as const,
        }));
      });
    }

    // Zero-key DuckDuckGo HTML fallback
    adapters.push(async () => {
      const ddgUrl = `https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`;
      const res = await this.fetchImpl(ddgUrl, {
        headers: { 'User-Agent': USER_AGENT },
        signal: AbortSignal.timeout(SEARCH_TIMEOUT_MS),
      });
      if (!res.ok) {
        throw new Error(`DuckDuckGo HTTP ${res.status}`);
      }
      const html = await res.text();
      return parseDuckDuckGoHtml(html, maxResults);
    });

    const errors: string[] = [];
    for (const runAdapter of adapters) {
      try {
        const results = await runAdapter();
        if (results.length > 0) {
          return { results };
        }
      } catch (err) {
        errors.push(err instanceof Error ? err.message : String(err));
      }
    }

    if (errors.length === adapters.length) {
      return {
        results: [],
        offline: true,
        warning: `All search providers failed (${errors.join('; ')})`,
      };
    }

    return { results: [] };
  }

  async fetchPage(
    url: string,
    maxChars = 6000
  ): Promise<{ url: string; title: string; text: string; error?: string }> {
    try {
      const res = await this.fetchImpl(url, {
        headers: { 'User-Agent': USER_AGENT },
        signal: AbortSignal.timeout(SEARCH_TIMEOUT_MS),
      });
      if (!res.ok) {
        return { url, title: '', text: '', error: `HTTP ${res.status}` };
      }
      const html = await res.text();
      const parsed = stripHtmlToReadableText(html, maxChars);
      return { url, title: parsed.title, text: parsed.text };
    } catch (err) {
      return {
        url,
        title: '',
        text: '',
        error: err instanceof Error ? err.message : String(err),
      };
    }
  }
}
