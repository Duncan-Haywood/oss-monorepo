// Second re-audit probe, 2026-11-28 (after PR #20197): values neither the tests nor the first probe use.
// Expected values from NIST SP 811 (2008), appendix B: F->K = (F + 459.67)/1.8; 1 ft3 = 0.028316846592 m3;
// 1 lb = 0.45359237 kg; 1 ft = 0.3048 m.
import { check } from "../node.mjs";
const HEAD = `ISO-10303-21;\nHEADER;\nFILE_DESCRIPTION((''),'2;1');\nFILE_NAME('','',(),(),'','','');\nFILE_SCHEMA(('IFC4'));\nENDSEC;\nDATA;\n`;
const model = (units, prop) => HEAD + [
  "#1=IFCPROJECT('0YvctVUKr0kugbFTf53O9L',$,'P',$,$,$,$,$,#5);",
  ...units,
  "#26=IFCSPACE('0BTBFw6f90Nfh9rP1dlXri',$,'001',$,$,$,$,$,.ELEMENT.,.SPACE.,$);",
  "#40=IFCPROPERTYSET('2XtwYdQJvA_eZmLqT9e9cw',$,'Pset_Probe',$,(#41));",
  prop,
  "#43=IFCRELDEFINESBYPROPERTIES('1kH1k8oQr1ZvL2xk4yVQmB',$,$,$,(#26),#40);",
].join("\n") + "\nENDSEC;\nEND-ISO-10303-21;\n";
const idsFor = (type, v) => `<?xml version="1.0"?><ids xmlns="http://standards.buildingsmart.org/IDS" xmlns:xs="http://www.w3.org/2001/XMLSchema"><info><title>t</title></info><specifications><specification name="s" ifcVersion="IFC4"><applicability minOccurs="1" maxOccurs="unbounded"><entity><name><simpleValue>IFCSPACE</simpleValue></name></entity></applicability><requirements><property dataType="${type}"><propertySet><simpleValue>Pset_Probe</simpleValue></propertySet><baseName><simpleValue>X</simpleValue></baseName><value>${v}</value></property></requirements></specification></specifications></ids>`;
const sv = (v) => `<simpleValue>${v}</simpleValue>`;
const range = (lo, hi) => `<xs:restriction base="xs:double"><xs:minInclusive value="${lo}"/><xs:maxInclusive value="${hi}"/></xs:restriction>`;
const T = "IFCTHERMODYNAMICTEMPERATUREMEASURE";
const K = "#2=IFCSIUNIT(*,.THERMODYNAMICTEMPERATUREUNIT.,$,.KELVIN.);";
const C = "#2=IFCSIUNIT(*,.THERMODYNAMICTEMPERATUREUNIT.,$,.DEGREE_CELSIUS.);";
const DIM = "#3=IFCDIMENSIONALEXPONENTS(0,0,0,0,1,0,0);";
const off = (measure, off) => [`#4=IFCMEASUREWITHUNIT(${measure},#2);`, `#6=IFCCONVERSIONBASEDUNITWITHOFFSET(#3,.THERMODYNAMICTEMPERATUREUNIT.,'F',#4,${off});`];
const rows = [];
const run = (name, expectNote, units, prop, type, v, want) => {
  const r = check(idsFor(type, v), model(units, prop));
  rows.push({ name, expectNote, want, got: r.pass, ok: r.pass === want });
};
const sp = (val, unit = "$") => `#41=IFCPROPERTYSINGLEVALUE('X',$,${val},${unit});`;
// -40 F (= -40 C = 233.15 K), Revit-style 5/9 ratio on kelvin, offset -459.67
const FR = [K, DIM, ...off("IFCRATIOMEASURE(0.5555555555555556)", "-459.67"), "#5=IFCUNITASSIGNMENT((#6));"];
run("-40F Revit ratio", "(-40+459.67)/1.8 = 233.15 K", FR, sp(`${T}(-40.)`), T, sv("233.15"), true);
run("-40F Revit ratio, -40 rejected", "-40 is not 233.15", FR, sp(`${T}(-40.)`), T, sv("-40"), false);
// 32 F on a Celsius base (5/9 C, offset 32): 0 C = 273.15 K
run("32F on DEGREE_CELSIUS", "(32-32)*5/9 + 273.15 = 273.15 K", [C, DIM, ...off("IFCREAL(0.5555555555555556)", "32."), "#5=IFCUNITASSIGNMENT((#6));"], sp(`${T}(32.)`), T, sv("273.15"), true);
// 98.6 F, IFC4 example encoding (1.8 K, -459.67), in a 309..311 K range
run("98.6F IFC4 example in 309..311 K", "(98.6+459.67)/1.8 = 310.15 K", [K, DIM, ...off("IFCREAL(1.8)", "-459.67"), "#5=IFCUNITASSIGNMENT((#6));"], sp(`${T}(98.6)`), T, range(309, 311), true);
run("98.6F IFC4 example vs 311..312 K", "310.15 below 311", [K, DIM, ...off("IFCREAL(1.8)", "-459.67"), "#5=IFCUNITASSIGNMENT((#6));"], sp(`${T}(98.6)`), T, range(311, 312), false);
// 50 ft3 = 1.4158423296 m3
run("50 ft3", "50 * 0.028316846592", ["#2=IFCSIUNIT(*,.VOLUMEUNIT.,$,.CUBIC_METRE.);", "#3=IFCDIMENSIONALEXPONENTS(3,0,0,0,0,0,0);", "#4=IFCMEASUREWITHUNIT(IFCVOLUMEMEASURE(0.028316846592),#2);", "#6=IFCCONVERSIONBASEDUNIT(#3,.VOLUMEUNIT.,'cubic foot',#4);", "#5=IFCUNITASSIGNMENT((#6));"], sp("IFCVOLUMEMEASURE(50.)"), "IFCVOLUMEMEASURE", sv("1.4158423296"), true);
// 2.5 lb on a GRAM base with no prefix: factor 453.59237 g
run("2.5 lb on GRAM base", "2.5 * 453.59237 g = 1.133980925 kg", ["#2=IFCSIUNIT(*,.MASSUNIT.,$,.GRAM.);", "#3=IFCDIMENSIONALEXPONENTS(0,1,0,0,0,0,0);", "#4=IFCMEASUREWITHUNIT(IFCMASSMEASURE(453.59237),#2);", "#6=IFCCONVERSIONBASEDUNIT(#3,.MASSUNIT.,'pound',#4);", "#5=IFCUNITASSIGNMENT((#6));"], sp("IFCMASSMEASURE(2.5)"), "IFCMASSMEASURE", sv("1.133980925"), true);
// 12 ft on a MILLI METRE base (304.8 mm)
run("12 ft on MILLI METRE", "12 * 304.8 mm = 3.6576 m", ["#2=IFCSIUNIT(*,.LENGTHUNIT.,.MILLI.,.METRE.);", "#3=IFCDIMENSIONALEXPONENTS(1,0,0,0,0,0,0);", "#4=IFCMEASUREWITHUNIT(IFCLENGTHMEASURE(304.8),#2);", "#6=IFCCONVERSIONBASEDUNIT(#3,.LENGTHUNIT.,'foot',#4);", "#5=IFCUNITASSIGNMENT((#6));"], sp("IFCLENGTHMEASURE(12.)"), "IFCLENGTHMEASURE", sv("3.6576"), true);
run("12 ft vs 3.66 m (near miss)", "3.6576 is 0.07% from 3.66, outside IDS's 1e-6 tolerance", ["#2=IFCSIUNIT(*,.LENGTHUNIT.,.MILLI.,.METRE.);", "#3=IFCDIMENSIONALEXPONENTS(1,0,0,0,0,0,0);", "#4=IFCMEASUREWITHUNIT(IFCLENGTHMEASURE(304.8),#2);", "#6=IFCCONVERSIONBASEDUNIT(#3,.LENGTHUNIT.,'foot',#4);", "#5=IFCUNITASSIGNMENT((#6));"], sp("IFCLENGTHMEASURE(12.)"), "IFCLENGTHMEASURE", sv("3.66"), false);
for (const r of rows) console.log(`${r.ok ? "OK  " : "FAIL"} ${r.name}: want pass=${r.want}, got ${r.got}  [${r.expectNote}]`);
console.log(`${rows.filter((r) => r.ok).length}/${rows.length} as expected`);
