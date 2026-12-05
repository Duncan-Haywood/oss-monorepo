// schema.org Product JSON-LD for a store piece. Kept in its own module with no
// network code: the strings below are vocabulary identifiers a crawler reads,
// never URLs the browser requests (the site build treats any https:// literal
// in a file that also fetches as a possible outside call).

/**
 * schema.org Product JSON-LD. The price range is an AggregateOffer with
 * lowPrice/highPrice; the description and the offer say it is an estimate.
 */
export function productJsonLd(piece, q, { url = '', image = '', category = '' } = {}) {
  const ld = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: piece.name,
    sku: piece.id,
    category: category || String(piece.category || ''),
    description: `${piece.description} Made to order to your measurements. Price range is a planning estimate until a maker quotes in writing.`.trim(),
  };
  if (url) ld.url = url;
  if (image) ld.image = image;
  const mat = (piece.materials || [])[0];
  if (mat && mat.name) ld.material = mat.name;
  if (piece.colourways && piece.colourways.length) ld.color = piece.colourways.join(', ');
  if (q) {
    ld.offers = {
      '@type': 'AggregateOffer',
      priceCurrency: 'USD',
      lowPrice: q.unit[0].toFixed(2),
      highPrice: q.unit[1].toFixed(2),
      offerCount: 1,
      availability: 'https://schema.org/PreOrder',
      description: 'Estimated price range for a made-to-order piece at the default configuration; a planning estimate, not a quote, until a maker confirms in writing.',
    };
    if (url) ld.offers.url = url;
  }
  return ld;
}

/** JSON for a <script type="application/ld+json"> body: '<' escaped so it cannot close the tag. */
export function jsonLdText(obj) {
  return JSON.stringify(obj).replace(/</g, '\\u003c').replace(/[\u2028\u2029]/g, (c) => `\\u${c.charCodeAt(0).toString(16)}`);
}
