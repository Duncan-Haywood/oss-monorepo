// The three catalogue length ratchets (title 70, meta description 160,
// og:description 200) applied to one page before it is written, so a
// generator's pre-flight check fails where CI would, instead of after a push.
//
// Episode 180 of saints-by-candlelight passed `generate.mjs --check-script`
// and then failed og-description-length.test.mjs in CI (148-character summary
// plus the page's fixed suffix); two sessions reported it on 2026-11-30.
//
//   import { lengthProblems } from '../../platform/pages/page-lengths.mjs';
//   lengthProblems('ventures/<venture>/<page>.html', html)  // [] when it fits
import { titleLength, MAX as TITLE_MAX, readBaseline as titleBaseline } from './title-length.mjs';
import { descriptionLength, MAX as DESC_MAX, readBaseline as descBaseline } from './description-length.mjs';
import { ogDescriptionLength, MAX as OG_MAX, readBaseline as ogBaseline } from './og-description-length.mjs';

const RATCHETS = [
  ['<title>', titleLength, TITLE_MAX, titleBaseline, 'title-length'],
  ['meta description', descriptionLength, DESC_MAX, descBaseline, 'description-length'],
  ['og:description', ogDescriptionLength, OG_MAX, ogBaseline, 'og-description-length'],
];

const cache = {};

/**
 * Ratchet failures for one rendered page: `relPath` is its path from the
 * repository root ('ventures/x/y.html'), as the baselines list it. A page the
 * baseline already lists is allowed (the ratchet only stops new ones).
 */
export function lengthProblems(relPath, html, baselines = null) {
  const out = [];
  for (const [label, measure, max, read, test] of RATCHETS) {
    const n = measure(html);
    if (n === null || n <= max) continue;
    const listed = baselines ? baselines[test] || [] : (cache[test] ??= read());
    if (listed.includes(relPath)) continue;
    out.push(`${label} is ${n} characters, over ${max} (platform/pages/${test}.test.mjs would fail)`);
  }
  return out;
}
