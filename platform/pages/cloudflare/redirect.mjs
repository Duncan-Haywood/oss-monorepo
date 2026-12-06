// The retired site Worker (2026-12-06). marisstella.app is served by AWS
// CloudFront since the 2026-12-05 cutover (platform/aws/stacks/site); this
// Worker keeps only its workers.dev address, which old links, issue templates
// and posts still use, and sends every request there to the same path on
// marisstella.app. No assets, no bindings, no custom domain.
export const SITE_ORIGIN = 'https://marisstella.app';

export function target(requestUrl) {
  const url = new URL(requestUrl);
  return `${SITE_ORIGIN}${url.pathname}${url.search}`;
}

export default {
  fetch(request) {
    return Response.redirect(target(request.url), 301);
  },
};
