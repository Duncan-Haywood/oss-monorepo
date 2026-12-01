// The path of a venture's landing page, resolved the way the site build
// resolves it (platform/pages/build.mjs: ENTRY_OVERRIDES, then
// ENTRY_CANDIDATES). The cross-posters used to read ventures/<slug>/index.html
// only, so a venture whose page is nested (tools/, store/, site/) was invisible
// to them: found when petal-and-wing launched with its storefront in store/.
import path from 'node:path';
import { ENTRY_CANDIDATES, ENTRY_OVERRIDES } from '../pages/build.mjs';

export function venturePageCandidates(repoRoot, slug) {
  const dir = path.join(repoRoot, 'ventures', slug);
  if (Object.hasOwn(ENTRY_OVERRIDES, slug)) return [path.join(dir, ENTRY_OVERRIDES[slug], 'index.html')];
  return ENTRY_CANDIDATES.map((rel) => path.join(dir, rel));
}

/** Read a venture's landing page HTML, or null when it has none. */
export async function readVenturePage(fs, repoRoot, slug) {
  for (const p of venturePageCandidates(repoRoot, slug)) {
    try {
      return await fs.readFile(p, 'utf8');
    } catch {
      // try the next candidate
    }
  }
  return null;
}
