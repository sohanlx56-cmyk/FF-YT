import { createApiApp } from './createApiApp';

// Keep raw body stream intact so Express json/urlencoded middleware parses uniformly
export const config = {
  api: {
    bodyParser: false,
  },
};

const apiApp = createApiApp();

function restoreApiRequestUrl(rawUrl: unknown): string | null {
  if (typeof rawUrl !== 'string' || rawUrl.length === 0) {
    return null;
  }
  try {
    const parsed = new URL(rawUrl, 'http://localhost');
    const rewrittenPath = parsed.searchParams.get('__path');
    if (
      typeof rewrittenPath === 'string' &&
      rewrittenPath.startsWith('/api/') &&
      !/[\r\n\\]/.test(rewrittenPath) &&
      !rewrittenPath.includes('//')
    ) {
      parsed.searchParams.delete('__path');
      const query = parsed.searchParams.toString();
      return query ? `${rewrittenPath}?${query}` : rewrittenPath;
    }
    return rawUrl;
  } catch {
    return null;
  }
}

export default function handler(req: any, res: any): void {
  try {
    const restored = restoreApiRequestUrl(req?.url);
    if (restored) {
      req.url = restored;
    }
    apiApp(req, res);
  } catch (err: any) {
    if (!res.headersSent) {
      res.statusCode = 500;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(
        JSON.stringify({
          ok: false,
          error: err?.message || 'Unexpected serverless API error.',
        })
      );
    }
  }
}
