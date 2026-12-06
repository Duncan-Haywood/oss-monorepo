// Writes ../schedule-p6-chrome.pdf: a GC's schedule laid out as Primavera P6 prints a layout (ID,
// name, original duration, start, finish, % complete, predecessors, total float, then the Gantt with
// bar labels), WBS bands indented by level, "A" on actual dates, a name wrapped onto a second line.
// Printed by Chromium (Skia), landscape. Run: NODE_PATH=$(npm root -g) node schedule-p6-chrome.cjs <out.pdf>
// (needs Playwright's Chromium). The project and dates are made up.
const { chromium } = require("playwright");

const rows = [
  ["band", 0, "Riverside Clinic TI", "48", "02-Mar-26 A", "08-May-26"],
  ["band", 1, "Level 1", "40", "02-Mar-26 A", "24-Apr-26"],
  ["band", 2, "General", "5", "02-Mar-26 A", "06-Mar-26 A"],
  ["act", "A1000", "Notice to proceed", "0", "", "02-Mar-26 A", "100%", "", "0"],
  [
    "act",
    "A1010",
    "Layout and underground",
    "5",
    "02-Mar-26 A",
    "06-Mar-26 A",
    "100%",
    "A1000",
    "0",
  ],
  ["band", 2, "Electrical", "15", "09-Mar-26 A", "27-Mar-26"],
  [
    "act",
    "E-1000",
    "Electrical rough-in, walls and ceilings, Level 1",
    "10",
    "09-Mar-26 A",
    "20-Mar-26",
    "45%",
    "A1010",
    "0",
  ],
  ["band", 2, "Plumbing", "10", "10-Mar-26 A", "23-Mar-26"],
  [
    "act",
    "P-1000",
    "Plumbing rough-in, Level 1",
    "10",
    "10-Mar-26 A",
    "23-Mar-26",
    "30%",
    "A1010",
    "2",
  ],
  [
    "act",
    "E-1100",
    "Electrical rough inspection",
    "1",
    "24-Mar-26",
    "24-Mar-26*",
    "0%",
    "E-1000, P-1000SS+2",
    "0",
  ],
  ["band", 1, "Milestones", "0", "08-May-26", "08-May-26"],
  ["act", "A1900", "Substantial completion", "0", "08-May-26", "", "0%", "E-1100", "0"],
];
const tr = (r) =>
  r[0] === "band"
    ? `<tr class="band l${r[1]}"><td></td><td style="padding-left:${6 + 14 * r[1]}px">${r[2]}</td><td class="n">${r[3]}</td><td>${r[4]}</td><td>${r[5]}</td><td></td><td></td><td></td><td class="g"></td></tr>`
    : `<tr><td>${r[1]}</td><td class="nm">${r[2]}</td><td class="n">${r[3]}</td><td>${r[4]}</td><td>${r[5]}</td><td class="n">${r[6]}</td><td>${r[7]}</td><td class="n">${r[8]}</td><td class="g"><span class="bar"></span> ${r[2]}</td></tr>`;
const html = `<!doctype html><html><head><style>
body{font-family:Arial,Helvetica,sans-serif;font-size:8pt;margin:0}
table{border-collapse:collapse;width:100%}
th,td{padding:2px 5px;vertical-align:top;text-align:left;white-space:nowrap}
th{border-bottom:1px solid #555}
td.nm{white-space:normal;width:150px} td.n{text-align:right}
tr.band td{font-weight:bold} tr.l0{background:#ffd} tr.l1{background:#dfd} tr.l2{background:#ddf}
td.g{width:260px;color:#333} .bar{display:inline-block;width:40px;height:6px;background:#36c}
.title{display:flex;justify-content:space-between;margin-bottom:6px}
</style></head><body>
<div class="title"><b>Riverside Clinic TI - Three-week lookahead</b><span>Data Date 01-Mar-26</span></div>
<table><thead><tr><th>Activity ID</th><th>Activity Name</th><th>Original<br>Duration</th><th>Start</th><th>Finish</th><th>Activity %<br>Complete</th><th>Predecessors</th><th>Total<br>Float</th><th>Mar 2026 &nbsp; Apr 2026 &nbsp; May 2026</th></tr></thead>
<tbody>${rows.map(tr).join("\n")}</tbody></table>
</body></html>`;

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  await page.setContent(html);
  await page.pdf({
    path: process.argv[2],
    format: "Letter",
    landscape: true,
    margin: { top: "0.5in", bottom: "0.5in", left: "0.4in", right: "0.4in" },
  });
  await browser.close();
})();
