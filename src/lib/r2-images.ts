// src/lib/r2-images.ts
// Build-time existence check for discourse header images on R2.
//
// Many `image:` URLs in frontmatter point at objects that have not been
// uploaded yet. Rendering them produces a broken hero image and — worse for
// sharing — a dead og:image, so WhatsApp/Facebook/X previews show no picture.
// We HEAD every image once per build and let pages fall back to the default
// image for anything R2 answers 404/403 for.
//
// Network errors / timeouts are treated as "present" so an R2 or CI network
// blip can never strip valid images from the site. Set SKIP_IMAGE_CHECK=1 to
// skip the check entirely (e.g. offline development).

const CONCURRENCY = 32;
const TIMEOUT_MS = 8000;

type Store = { promise?: Promise<Set<string>> };
const store: Store = ((globalThis as Record<string, unknown>).__suhbaR2ImageCheck ??= {}) as Store;

async function headStatus(url: string): Promise<number> {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch(url, { method: 'HEAD', signal: AbortSignal.timeout(TIMEOUT_MS) });
      return res.status;
    } catch {
      // retry once, then give up as "unknown"
    }
  }
  return 0;
}

/** Returns the subset of `urls` that R2 reports as missing (404/403/410). */
export function getMissingImages(urls: string[]): Promise<Set<string>> {
  if (store.promise) return store.promise;
  store.promise = (async () => {
    const missing = new Set<string>();
    if (process.env.SKIP_IMAGE_CHECK === '1') return missing;
    const unique = [...new Set(urls.filter(Boolean))];
    let i = 0;
    let unknown = 0;
    async function worker() {
      while (i < unique.length) {
        const url = unique[i++];
        const status = await headStatus(url);
        if (status === 404 || status === 403 || status === 410) missing.add(url);
        else if (status === 0) unknown++;
      }
    }
    await Promise.all(Array.from({ length: CONCURRENCY }, worker));
    console.log(
      `[r2-images] checked ${unique.length} images: ${missing.size} missing (default image used), ${unknown} unreachable (kept)`
    );
    return missing;
  })();
  return store.promise;
}
