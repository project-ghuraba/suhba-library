// src/pages/indexes/quotes.json.ts
// Generates /indexes/quotes.json at build time.
// Shape: [{ quote, slug, speaker: [...], speakers: [display names], title }, ...]
// `speakers` prefers speaker_full (used by the home page Randomise button).

import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';

export const GET: APIRoute = async () => {
  const discourses = await getCollection('discourses', ({ data }) => data.status === 'published');

  const quotes: Array<{ quote: string; slug: string; speaker: string[]; speakers: string[]; title: string }> = [];

  for (const d of discourses) {
    for (const quote of d.data.quotes_verified ?? []) {
      quotes.push({
        quote,
        slug: d.data.slug,
        speaker: d.data.speaker,
        speakers: d.data.speaker_full ? [d.data.speaker_full] : d.data.speaker,
        title: d.data.title,
      });
    }
  }

  return new Response(JSON.stringify(quotes), {
    headers: { 'Content-Type': 'application/json' },
  });
};
