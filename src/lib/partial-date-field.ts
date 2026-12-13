// Behaviour for <PartialDateField>: three digit segments inside one box
// (yyyy / mm / dd, blank = wildcard) plus a calendar popup.
//
// Typing is handled entirely here — no native date input — so values are
// never reset mid-entry and every keystroke is kept.

import type { PartialDate } from './partial-date';

type Seg = 'y' | 'm' | 'd';

export interface PartialDateFieldCtl {
  get(): PartialDate;
  clear(): void;
  /** Year range offered by the calendar, and the month it opens on when empty. */
  setRange(minYear: number, maxYear: number, defaultView: { y: number; m: number }): void;
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July',
  'August', 'September', 'October', 'November', 'December'];
const DOW = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];
const SEPARATORS = new Set(['/', '-', '.', ' ']);

const daysIn = (y: number, m: number) => new Date(y, m, 0).getDate();

export function initPartialDateField(root: HTMLElement, onChange: () => void): PartialDateFieldCtl {
  const segs = {
    y: root.querySelector<HTMLInputElement>('[data-seg="y"]')!,
    m: root.querySelector<HTMLInputElement>('[data-seg="m"]')!,
    d: root.querySelector<HTMLInputElement>('[data-seg="d"]')!,
  };
  const order: Seg[] = ['y', 'm', 'd'];
  const box      = root.querySelector<HTMLElement>('.pdf-box')!;
  const calBtn   = root.querySelector<HTMLButtonElement>('.pdf-cal-btn')!;
  const pop      = root.querySelector<HTMLElement>('.pdf-pop')!;
  const grid     = root.querySelector<HTMLElement>('.pdf-grid')!;
  const selMonth = root.querySelector<HTMLSelectElement>('.pdf-pop-month')!;
  const selYear  = root.querySelector<HTMLSelectElement>('.pdf-pop-year')!;

  let minYear = 1900, maxYear = new Date().getFullYear();
  let defaultView = { y: maxYear, m: new Date().getMonth() + 1 };
  let viewY = defaultView.y, viewM = defaultView.m;
  let focusDay = 1;

  MONTHS.forEach((name, i) => selMonth.add(new Option(name, String(i + 1))));

  // ── Values ────────────────────────────────────────────────────────────────

  function read(seg: Seg): number | null {
    const v = segs[seg].value;
    if (seg === 'y') return /^\d{4}$/.test(v) ? Number(v) : null;
    const n = Number(v);
    if (!v || !n) return null;
    return seg === 'm' ? (n <= 12 ? n : null) : (n <= 31 ? n : null);
  }

  const get = (): PartialDate => ({ y: read('y'), m: read('m'), d: read('d') });

  let last = '';
  function emit() {
    const key = JSON.stringify(get());
    if (key === last) return;
    last = key;
    onChange();
  }

  function set(seg: Seg, v: string) {
    if (segs[seg].value !== v) segs[seg].value = v;
    segs[seg].removeAttribute('aria-invalid');
  }

  function setAll(y: string, m: string, d: string) {
    set('y', y); set('m', m); set('d', d);
    emit();
  }

  const pad = (n: number) => String(n).padStart(2, '0');

  function padSeg(seg: Seg) {
    if (seg === 'y') {
      const v = segs.y.value;
      if (v && v.length < 4) segs.y.setAttribute('aria-invalid', 'true');
      return;
    }
    const v = segs[seg].value;
    if (v === '0') set(seg, '');
    else if (v.length === 1) set(seg, '0' + v);
  }

  // ── Segment editing ───────────────────────────────────────────────────────

  function focusSeg(seg: Seg | undefined, select = true) {
    if (!seg) return;
    const el = segs[seg];
    el.focus();
    if (select) el.select();
    else el.setSelectionRange(el.value.length, el.value.length);
  }

  const next = (seg: Seg) => order[order.indexOf(seg) + 1];
  const prev = (seg: Seg) => order[order.indexOf(seg) - 1];

  // Normalises freshly typed digits; returns true when the segment is complete.
  function normalise(seg: Seg, v: string): { v: string; done: boolean } {
    if (seg === 'y') return { v: v.slice(0, 4), done: v.length >= 4 };
    if (!v) return { v: '', done: false };
    const max = seg === 'm' ? 12 : 31;
    const firstMax = seg === 'm' ? 1 : 3; // a first digit above this can't start a 2-digit value
    if (v.length === 1) {
      return Number(v) > firstMax ? { v: '0' + v, done: true } : { v, done: false };
    }
    const n = Number(v.slice(0, 2));
    if (n === 0) return { v: '0', done: false };
    if (n > max) return { v: '0' + v[1], done: v[1] !== '0' };
    return { v: v.slice(0, 2), done: true };
  }

  for (const seg of order) {
    const el = segs[seg];

    el.addEventListener('focus', () => el.select());
    // Clicking places the caret; select instead so typing replaces the segment.
    el.addEventListener('mouseup', e => { e.preventDefault(); el.select(); });

    el.addEventListener('input', () => {
      const digits = el.value.replace(/\D/g, '');
      const { v, done } = normalise(seg, digits);
      set(seg, v);
      emit();
      if (done && next(seg)) focusSeg(next(seg));
    });

    el.addEventListener('blur', () => { padSeg(seg); });

    el.addEventListener('keydown', e => {
      const atStart = el.selectionStart === 0;
      const atEnd   = el.selectionEnd === el.value.length;

      if (SEPARATORS.has(e.key)) {
        e.preventDefault();
        padSeg(seg);
        focusSeg(next(seg));
      } else if (e.key === 'Backspace' && el.value === '' && prev(seg)) {
        e.preventDefault();
        focusSeg(prev(seg), false);
      } else if (e.key === 'ArrowLeft' && atStart && prev(seg)) {
        e.preventDefault();
        focusSeg(prev(seg));
      } else if (e.key === 'ArrowRight' && atEnd && next(seg)) {
        e.preventDefault();
        focusSeg(next(seg));
      } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        e.preventDefault();
        step(seg, e.key === 'ArrowUp' ? 1 : -1);
      } else if (e.key.length === 1 && !/\d/.test(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault(); // letters etc.
      }
    });
  }

  function step(seg: Seg, dir: 1 | -1) {
    const cur = read(seg);
    if (seg === 'y') {
      const n = cur === null ? (dir > 0 ? minYear : maxYear) : cur + dir;
      set('y', String(Math.min(Math.max(n, 1000), 9999)));
    } else {
      const max = seg === 'm' ? 12 : 31;
      const n = cur === null ? (dir > 0 ? 1 : max) : ((cur - 1 + dir + max) % max) + 1;
      set(seg, pad(n));
    }
    segs[seg].select();
    emit();
  }

  // Paste a whole date into any segment: 2010-12-05, 2010/12, 05/12/2010 …
  box.addEventListener('paste', e => {
    const text = e.clipboardData?.getData('text') ?? '';
    const parts = text.trim().split(/[^\d]+/).filter(Boolean);
    if (parts.length < 2 && !/^\d{8}$/.test(text.trim())) return; // single number: normal typing rules
    e.preventDefault();
    let y = '', m = '', d = '';
    if (parts.length === 1) { const t = parts[0]; [y, m, d] = [t.slice(0, 4), t.slice(4, 6), t.slice(6, 8)]; }
    else if (parts[0].length === 4) [y, m = '', d = ''] = parts;
    else if (parts[parts.length - 1].length === 4) {
      // dd/mm/yyyy or mm/yyyy
      y = parts[parts.length - 1];
      if (parts.length === 3) [d, m] = parts; else m = parts[0];
    } else return;
    const norm = (v: string, s: Seg) => (v ? normalise(s, v).v : '');
    setAll(norm(y, 'y'), norm(m, 'm'), norm(d, 'd'));
    padSeg('m'); padSeg('d'); padSeg('y');
  });

  // Clicking empty space in the box focuses the first empty segment.
  box.addEventListener('mousedown', e => {
    if (e.target !== box) return;
    e.preventDefault();
    focusSeg(order.find(s => !segs[s].value) ?? 'd');
  });

  // ── Calendar popup ────────────────────────────────────────────────────────

  function fillYears() {
    const cur = read('y');
    const lo = Math.min(minYear, cur ?? minYear, viewY);
    const hi = Math.max(maxYear, cur ?? maxYear, viewY);
    selYear.length = 0;
    for (let y = hi; y >= lo; y--) selYear.add(new Option(String(y), String(y)));
  }

  function renderGrid(focus = false) {
    selMonth.value = String(viewM);
    if (!selYear.querySelector(`option[value="${viewY}"]`)) fillYears();
    selYear.value = String(viewY);

    const { y: sy, m: sm, d: sd } = get();
    const total = daysIn(viewY, viewM);
    focusDay = Math.min(Math.max(focusDay, 1), total);
    const lead = (new Date(viewY, viewM - 1, 1).getDay() + 6) % 7; // Monday-first

    const frag = document.createDocumentFragment();
    for (const name of DOW) {
      const h = document.createElement('span');
      h.className = 'pdf-dow';
      h.setAttribute('aria-hidden', 'true');
      h.textContent = name;
      frag.appendChild(h);
    }
    for (let i = 0; i < lead; i++) frag.appendChild(document.createElement('span'));
    for (let day = 1; day <= total; day++) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'pdf-day';
      b.dataset.day = String(day);
      b.textContent = String(day);
      b.tabIndex = day === focusDay ? 0 : -1;
      b.setAttribute('aria-label', `${day} ${MONTHS[viewM - 1]} ${viewY}`);
      b.setAttribute('aria-pressed', String(sy === viewY && sm === viewM && sd === day));
      frag.appendChild(b);
    }
    grid.replaceChildren(frag);
    if (focus) grid.querySelector<HTMLButtonElement>(`[data-day="${focusDay}"]`)?.focus();
  }

  function moveView(months: number, focus = false) {
    const t = viewY * 12 + (viewM - 1) + months;
    viewY = Math.floor(t / 12);
    viewM = (t % 12) + 1;
    renderGrid(focus);
  }

  function openPop() {
    const { y, m, d } = get();
    viewY = y ?? defaultView.y;
    viewM = m ?? (y ? 1 : defaultView.m);
    focusDay = d ?? 1;
    fillYears();
    pop.hidden = false;
    calBtn.setAttribute('aria-expanded', 'true');
    renderGrid(true);
    document.addEventListener('pointerdown', outside, true);
  }

  function closePop(returnFocus = true) {
    if (pop.hidden) return;
    pop.hidden = true;
    calBtn.setAttribute('aria-expanded', 'false');
    document.removeEventListener('pointerdown', outside, true);
    if (returnFocus) calBtn.focus();
  }

  function outside(e: Event) {
    if (!root.contains(e.target as Node)) closePop(false);
  }

  calBtn.addEventListener('click', () => (pop.hidden ? openPop() : closePop()));

  root.addEventListener('focusout', e => {
    const to = (e as FocusEvent).relatedTarget as Node | null;
    if (to && !root.contains(to)) closePop(false);
  });

  pop.addEventListener('keydown', e => {
    if (e.key === 'Escape') { e.preventDefault(); closePop(); }
  });

  pop.querySelectorAll<HTMLButtonElement>('.pdf-nav').forEach(b =>
    b.addEventListener('click', () => moveView(Number(b.dataset.nav))));
  selMonth.addEventListener('change', () => { viewM = Number(selMonth.value); renderGrid(); });
  selYear.addEventListener('change',  () => { viewY = Number(selYear.value);  renderGrid(); });

  grid.addEventListener('click', e => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('.pdf-day');
    if (!b) return;
    setAll(String(viewY), pad(viewM), pad(Number(b.dataset.day)));
    closePop();
  });

  grid.addEventListener('keydown', e => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('.pdf-day');
    if (!b) return;
    const moves: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
    if (e.key in moves) {
      e.preventDefault();
      const target = Number(b.dataset.day) + moves[e.key];
      const total = daysIn(viewY, viewM);
      if (target < 1) { moveView(-1); focusDay = daysIn(viewY, viewM) + target; renderGrid(true); }
      else if (target > total) { focusDay = target - total; moveView(1, true); }
      else { focusDay = target; renderGrid(true); }
    } else if (e.key === 'PageUp' || e.key === 'PageDown') {
      e.preventDefault();
      focusDay = Number(b.dataset.day);
      moveView(e.key === 'PageUp' ? -1 : 1, true);
    }
  });

  pop.querySelector('[data-act="month"]')!.addEventListener('click', () => {
    setAll(String(viewY), pad(viewM), '');
    closePop();
  });
  pop.querySelector('[data-act="clear"]')!.addEventListener('click', () => {
    setAll('', '', '');
    closePop();
  });

  return {
    get,
    clear() { set('y', ''); set('m', ''); set('d', ''); last = JSON.stringify(get()); closePop(false); },
    setRange(lo, hi, view) { minYear = lo; maxYear = hi; defaultView = view; },
  };
}
