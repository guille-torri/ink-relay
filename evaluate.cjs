'use strict';

// VOLUTA is a same-scan comparison. Its scores never select a map or fill a gap.
const offsets = [-16, -8, 0, 8, 16];
const ratio = (n, d) => d ? n / d : null;

function counts() {
  return {
    valid: 0, june: 0, july: 0, baseline: 0, extra: 0,
    baselineHigh: 0, baselineAgreed: 0,
    extraRefHigh: 0, extraHigh: 0, extraAgreed: 0,
    overlap: 0, disagree: 0, disagreeAgreed: 0, bothHigh: 0, bothAgreed: 0
  };
}

// High means score >= threshold. Agreed counts the subset also high in VOLUTA.
function summary(turn, primary, limit, threshold, c, n, matches) {
  return {
    turn, primary, limit, threshold, ...c,
    covered: c.baseline + c.extra,
    mergedHigh: c.baselineHigh + c.extraHigh,
    mergedAgreed: c.baselineAgreed + c.extraAgreed,
    gain: ratio(c.extra, c.baseline),
    extraAgreement: ratio(c.extraAgreed, c.extraHigh),
    extraPrevalence: ratio(c.extraRefHigh, c.extra),
    control: { n, offsets: [...offsets], matches, rates: matches.map(m => ratio(m, n)) }
  };
}

function evaluate(turn, w, h, a, b, ref, limit = 30, threshold = 128) {
  const size = w * h;
  if (!Number.isInteger(w) || !Number.isInteger(h) || w <= 0 || h <= 0 ||
      [a, b, ref, ref?.valid].some(x => x?.length !== size)) {
    throw new RangeError('Maps, reference and mask must share a positive w by h grid');
  }
  if (!Number.isFinite(limit) || limit < 0 || !Number.isFinite(threshold) ||
      threshold < 0 || threshold > 255) throw new RangeError('Invalid limit or threshold');

  const usable = p => p != null && p.d >= 0 && p.d <= limit;
  const c = counts();
  for (let i = 0; i < size; i++) {
    if (!ref.valid[i]) continue;
    c.valid++;
    if (usable(a[i])) c.june++;
    if (usable(b[i])) c.july++;
  }
  // Break coverage ties in favor of June. Keep the primary even when its score is low.
  const primary = c.june >= c.july ? 'june' : 'july';
  const [first, second] = primary === 'june' ? [a, b] : [b, a];
  c.baseline = c[primary];
  let n = 0;
  const matches = offsets.map(() => 0);
  for (let i = 0; i < size; i++) {
    if (!ref.valid[i]) continue;
    const p = first[i], q = second[i], high = ref[i] >= threshold;
    if (usable(p)) {
      const mainHigh = p.score >= threshold;
      if (mainHigh) {
        c.baselineHigh++;
        if (high) c.baselineAgreed++;
      }
      if (!usable(q)) continue;
      c.overlap++;
      if (mainHigh !== (q.score >= threshold)) {
        c.disagree++;
        if (high) c.disagreeAgreed++;
      } else if (mainHigh) {
        c.bothHigh++;
        if (high) c.bothAgreed++;
      }
      continue;
    }
    if (!usable(q)) continue;
    c.extra++;
    if (high) c.extraRefHigh++;
    if (q.score < threshold) continue;
    c.extraHigh++;
    if (high) c.extraAgreed++;

    // One observation per added high cell. All shifts must stay on the same valid row.
    const x = i % w;
    if (!offsets.every(dx => x + dx >= 0 && x + dx < w && ref.valid[i + dx])) continue;
    n++;
    for (let j = 0; j < offsets.length; j++) {
      if (ref[i + offsets[j]] >= threshold) matches[j]++;
    }
  }
  return summary(turn, primary, limit, threshold, c, n, matches);
}

// Pool raw counts after per-turn selection. Each turn contributes once.
function pool(rows) {
  if (!rows.length) throw new Error('Expected at least one turn');
  const { limit, threshold } = rows[0];
  const c = counts(), seen = new Set(), matches = offsets.map(() => 0);
  let n = 0;
  for (const r of rows) {
    if (r.limit !== limit || r.threshold !== threshold) throw new Error('Inconsistent settings');
    if (r.primary === 'per-turn' || seen.has(String(r.turn))) throw new Error('Expected distinct turns');
    seen.add(String(r.turn));
    for (const k of Object.keys(c)) c[k] += r[k];
    n += r.control.n;
    for (let j = 0; j < offsets.length; j++) matches[j] += r.control.matches[j];
  }
  return summary('all', 'per-turn', limit, threshold, c, n, matches);
}

module.exports = { evaluate, pool };
