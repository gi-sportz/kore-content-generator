import { describe, expect, it, vi } from 'vitest';
import {
  parseDuckDuckGoHtml,
  stripHtmlToReadableText,
  WebSearchService,
} from '../src/web-search.js';

describe('WebSearchService', () => {
  it('strips scripts/styles and extracts clean title + body text from HTML', () => {
    const html = `
      <html>
        <head><title>NXL World Cup 2026 Finals</title><style>.x{color:red}</style></head>
        <body>
          <script>alert(1)</script>
          <main><h1>Pro Champions</h1><p>Houston Heat battled San Diego Dynasty in Kissimmee.</p></main>
        </body>
      </html>
    `;
    const parsed = stripHtmlToReadableText(html, 500);
    expect(parsed.title).toBe('NXL World Cup 2026 Finals');
    expect(parsed.text).toContain('Houston Heat battled San Diego Dynasty');
    expect(parsed.text).not.toContain('alert(1)');
  });

  it('uses Tavily when TAVILY_API_KEY is set and falls back to DuckDuckGo when primary fails', async () => {
    const ddgHtml = `
      <a class="result__a" href="https://nxlpaintball.com/worldcup2026">NXL World Cup 2026 Results</a>
      <a class="result__snippet">Official pro standings and brackets from World Cup 2026.</a>
    `;

    const fetchMock = vi.fn(async (input: string | URL | Request) => {
      const url = String(input);
      if (url.includes('tavily.com')) {
        return { ok: false, status: 503, json: async () => ({}), text: async () => '' } as Response;
      }
      return {
        ok: true,
        status: 200,
        text: async () => ddgHtml,
        json: async () => ({}),
      } as Response;
    });

    const service = new WebSearchService({
      env: { TAVILY_API_KEY: 'tvly-broken' },
      fetchImpl: fetchMock as unknown as typeof fetch,
    });

    const res = await service.search('NXL World Cup 2026 standings', 3);
    expect(res.offline).toBeFalsy();
    expect(res.results).toHaveLength(1);
    expect(res.results[0]).toMatchObject({
      title: 'NXL World Cup 2026 Results',
      url: 'https://nxlpaintball.com/worldcup2026',
      sourceProvider: 'duckduckgo',
    });
  });

  it('returns offline: true instead of throwing when network is unreachable', async () => {
    const service = new WebSearchService({
      env: {},
      fetchImpl: vi.fn(async () => {
        throw new Error('ENOTFOUND');
      }) as unknown as typeof fetch,
    });

    const res = await service.search('NXL World Cup');
    expect(res.offline).toBe(true);
    expect(res.results).toEqual([]);
  });

  it('supports Tavily, Brave, and Exa adapters in priority order and unwraps DuckDuckGo uddg redirects', async () => {
    const tavilyService = new WebSearchService({
      env: { TAVILY_API_KEY: 'tvly-ok' },
      fetchImpl: vi.fn(async () => ({
        ok: true,
        status: 200,
        json: async () => ({
          results: [
            {
              title: 'JT Paintball Pro Roster',
              url: 'https://jtpaintball.com/pro',
              content: 'Proflex frames and tournament teams.',
            },
          ],
        }),
      })) as unknown as typeof fetch,
    });
    const tavilyRes = await tavilyService.search('JT Proflex pro roster', 2);
    expect(tavilyRes.results).toEqual([
      {
        title: 'JT Paintball Pro Roster',
        url: 'https://jtpaintball.com/pro',
        snippet: 'Proflex frames and tournament teams.',
        sourceProvider: 'tavily',
      },
    ]);

    const braveToExaFetch = vi.fn(async (input: string | URL | Request) => {
      const url = String(input);
      if (url.includes('brave.com')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({ web: { results: [] } }),
        } as Response;
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({
          results: [
            {
              title: 'Exa Match: Dynasty Wins',
              url: 'https://paintball.example/dynasty',
              text: 'San Diego Dynasty clinched the Sunday finals point.',
            },
          ],
        }),
      } as Response;
    });

    const braveExaService = new WebSearchService({
      env: { BRAVE_SEARCH_API_KEY: 'brv-empty', EXA_API_KEY: 'exa-ok' },
      fetchImpl: braveToExaFetch as unknown as typeof fetch,
    });
    const exaRes = await braveExaService.search('Dynasty finals', 2);
    expect(exaRes.results).toEqual([
      {
        title: 'Exa Match: Dynasty Wins',
        url: 'https://paintball.example/dynasty',
        snippet: 'San Diego Dynasty clinched the Sunday finals point.',
        sourceProvider: 'exa',
      },
    ]);

    const ddgRedirectHtml = `
      <a rel="nofollow" href="//duckduckgo.com/l/?uddg=https%3A%2F%2Fnxlpaintball.com%2Fbrackets&amp;rut=abc" class="result__a"><b>NXL</b> &amp; Brackets</a>
      <a class="result__snippet">Live <b>pro</b> &quot;brackets&quot; &amp; scores.</a>
    `;
    const parsedDdg = parseDuckDuckGoHtml(ddgRedirectHtml, 5);
    expect(parsedDdg).toEqual([
      {
        title: 'NXL & Brackets',
        url: 'https://nxlpaintball.com/brackets',
        snippet: 'Live pro "brackets" & scores.',
        sourceProvider: 'duckduckgo',
      },
    ]);
  });

  it('fetches and cleans readable page text and surfaces HTTP/network errors gracefully', async () => {
    const service = new WebSearchService({
      env: {},
      fetchImpl: vi.fn(async (input: string | URL | Request) => {
        const url = String(input);
        if (url.endsWith('/missing')) {
          return { ok: false, status: 404, text: async () => 'Not Found' } as Response;
        }
        if (url.endsWith('/down')) {
          throw new Error('ECONNRESET');
        }
        return {
          ok: true,
          status: 200,
          text: async () =>
            '<html><head><title>Event &amp; Recap</title></head><body><nav>Menu</nav><article>Heat 7 - Dynasty 5</article><footer>Copyright</footer></body></html>',
        } as Response;
      }) as unknown as typeof fetch,
    });

    const okPage = await service.fetchPage('https://nxlpaintball.com/recap', 100);
    expect(okPage).toEqual({
      url: 'https://nxlpaintball.com/recap',
      title: 'Event & Recap',
      text: 'Event & Recap Heat 7 - Dynasty 5',
    });
    expect(okPage.text).not.toContain('Menu');
    expect(okPage.text).not.toContain('Copyright');

    const missingPage = await service.fetchPage('https://nxlpaintball.com/missing');
    expect(missingPage.error).toBe('HTTP 404');
    expect(missingPage.text).toBe('');

    const downPage = await service.fetchPage('https://nxlpaintball.com/down');
    expect(downPage.error).toBe('ECONNRESET');
    expect(downPage.text).toBe('');
  });
});
