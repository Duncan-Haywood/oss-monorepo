// The free login banner builder on /cmmc-login-banner. Reads the form and rewrites the five <pre>
// outputs with textContent only, so nothing typed ever passes through HTML parsing. Nothing is sent
// or stored. The wording is login-banner-lib.mjs's, copied as login-banner-lib.js by build.mjs.

import { buildBanner } from "./login-banner-lib.js";

const $ = (id) => document.getElementById(id);
const form = $("banner-form");

function update() {
  const b = buildBanner({
    company: $("banner-company").value,
    contact: $("banner-contact").value,
    cui: $("banner-cui").checked,
    exportControlled: $("banner-expt").checked,
  });
  $("banner-out-title").textContent = b.title;
  $("banner-out-windows").textContent = b.windows;
  $("banner-out-plain").textContent = b.plain;
  $("banner-out-ssh").textContent = b.sshConfig;
  $("banner-out-mac").textContent = b.mac;
}

if (form) {
  form.addEventListener("input", update);
  form.addEventListener("submit", (e) => e.preventDefault());
}
