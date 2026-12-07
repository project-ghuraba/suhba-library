// src/pages/indexes/on-this-day/[day].json.ts
// /indexes/on-this-day/MM-DD.json — suhbas delivered on this month/day in any year.
// Lets the home page "On This Day" fetch a few hundred bytes instead of the
// full 2 MB+ search index. Undated suhbas (1900-01-01 placeholder) are excluded.

import type { APIRoute, GetStaticPaths } from 'astro';
import { getCollection } from 'astro:content';

export const getStaticPaths: GetStaticPaths = async () => {
  const discourses = await getCollection('discourses', ({ data }) => data.status === 'published');
  const byDay = new Map<string, Array<Record<string, unknown>>>();
  // Every calendar day gets a file (empty array when nothing matches) so the client never 404s.
  for (let m = 1; m <= 12; m++) {
    const days = new Date(Date.UTC(2024, m, 0)).getUTCDate(); // leap year → includes 02-29
    for (let d = 1; d <= days; d++) byDay.set(`${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`, []);
  }
  for (const d of discourses) {
    if (d.data.date.getUTCFullYear() === 1900) continue;
    const iso = d.data.date.toISOString().slice(0, 10);
    byDay.get(iso.slice(5))?.push({
      slug: d.data.slug,
      title: d.data.title,
      date: iso,
      date_hijri: d.data.date_hijri ?? '',
      speaker: d.data.speaker,
      location_country: d.data.location_country,
      location_city: d.data.location_city ?? null,
    });
  }
  return [...byDay.entries()].map(([day, items]) => ({
    params: { day },
    props: { items: items.sort((a, b) => String(b.date).localeCompare(String(a.date))) },
  }));
};

export const GET: APIRoute = ({ props }) =>
  new Response(JSON.stringify(props.items), { headers: { 'Content-Type': 'application/json' } });
