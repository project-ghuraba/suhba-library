// Partial-date ("wildcard") matching for the search page date filters.
//
// A bound is any combination of year / month / day; blank parts are wildcards.
// Rules (hybrid):
//   • The leading filled parts starting from the YEAR (Y, Y-M, Y-M-D) form a
//     chronological bound: From 2010/06 → To 2015/03 = June 2010 … March 2015.
//   • Filled parts that are NOT part of that chain (no year, or a day with a
//     blank month) form a recurring pattern compared within each year/month:
//     From --/12/-- → To --/12/-- = every December.
//   • When both bounds use the same pattern parts and From > To, the pattern
//     wraps: From --/11/-- → To --/02/-- = November–February in every year.
//
// Pure module (no DOM) so it can be unit-tested in Node.

export interface PartialDate {
  y: number | null;
  m: number | null;
  d: number | null;
}

type Key = 'y' | 'm' | 'd';
type Tuple = number[];

const UNDATED_PREFIX = '1900';

export function isEmptyPartial(p: PartialDate): boolean {
  return p.y === null && p.m === null && p.d === null;
}

function chronoKeys(p: PartialDate): Key[] {
  if (p.y === null) return [];
  if (p.m === null) return ['y'];
  if (p.d === null) return ['y', 'm'];
  return ['y', 'm', 'd'];
}

function patternKeys(p: PartialDate, chrono: Key[]): Key[] {
  return (['m', 'd'] as Key[]).filter(k => p[k] !== null && !chrono.includes(k));
}

function pick(p: PartialDate, keys: Key[]): Tuple {
  return keys.map(k => p[k] as number);
}

function cmp(a: Tuple, b: Tuple): number {
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] - b[i];
  return 0;
}

export function parseIso(iso: string): PartialDate {
  const [y, m, d] = iso.split('-').map(Number);
  return { y, m, d };
}

/**
 * Builds a predicate over ISO 'YYYY-MM-DD' strings, or null when both bounds
 * are empty (no date filtering). Undated entries (1900-…) never match an
 * active date filter.
 */
export function makeDateMatcher(
  from: PartialDate,
  to: PartialDate,
): ((iso: string) => boolean) | null {
  if (isEmptyPartial(from) && isEmptyPartial(to)) return null;

  const fc = chronoKeys(from), tc = chronoKeys(to);
  const fp = patternKeys(from, fc), tp = patternKeys(to, tc);
  const fChrono = pick(from, fc), tChrono = pick(to, tc);
  const fPat = pick(from, fp), tPat = pick(to, tp);

  const samePattern = fp.length > 0 && fp.join() === tp.join();
  const wraps = samePattern && cmp(fPat, tPat) > 0;

  return (iso: string) => {
    if (!iso || iso.startsWith(UNDATED_PREFIX)) return false;
    const date = parseIso(iso);

    if (fc.length && cmp(pick(date, fc), fChrono) < 0) return false;
    if (tc.length && cmp(pick(date, tc), tChrono) > 0) return false;

    if (samePattern) {
      const k = pick(date, fp);
      return wraps
        ? cmp(k, fPat) >= 0 || cmp(k, tPat) <= 0
        : cmp(k, fPat) >= 0 && cmp(k, tPat) <= 0;
    }
    if (fp.length && cmp(pick(date, fp), fPat) < 0) return false;
    if (tp.length && cmp(pick(date, tp), tPat) > 0) return false;
    return true;
  };
}
