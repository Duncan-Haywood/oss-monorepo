// Independent unit probes for the ids-model-check re-audit (not the author's test).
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
// 1. Revit-style encoding: 5/9 as a ratio measure on Kelvin, offset -459.67; 68 F = 293.15 K
run("68F, 5/9 IFCRATIOMEASURE K, -459.67", "(68+459.67)*5/9 = 293.15 K", [K, DIM, ...off("IFCRATIOMEASURE(0.5555555555555556)", "-459.67"), "#5=IFCUNITASSIGNMENT((#6));"], sp(`${T}(68.)`), T, sv("293.15"), true);
run("68F, same, wrong value 68 rejected", "68 is not 293.15", [K, DIM, ...off("IFCRATIOMEASURE(0.5555555555555556)", "-459.67"), "#5=IFCUNITASSIGNMENT((#6));"], sp(`${T}(68.)`), T, sv("68"), false);
// 2. Fahrenheit on a Celsius base: 5/9 C, offset 32; 77 F = 25 C = 298.15 K
run("77F, 5/9 on DEGREE_CELSIUS, offset 32", "(77-32)*5/9 + 273.15 = 298.15 K", [C, DIM, ...off("IFCREAL(0.5555555555555556)", "32."), "#5=IFCUNITASSIGNMENT((#6));"], sp(`${T}(77.)`), T, sv("298.15"), true);
// 3. Property-level unit override: project in Kelvin, the property carries the IFC4-example Fahrenheit unit
run("212F via property Unit, project Kelvin", "(212+459.67)/1.8 = 373.15 K", [K, DIM, ...off("IFCREAL(1.8)", "-459.67"), "#5=IFCUNITASSIGNMENT((#2));"], sp(`${T}(212.)`, "#6"), T, sv("373.15"), true);
// 4. Bounded value in Fahrenheit (IFC4 example encoding): 68..77 F = 293.15..298.15 K inside a 293..299 K range
run("bounded 68..77F inside 293..299 K", "293.15 and 298.15 both in range", [K, DIM, ...off("IFCREAL(1.8)", "-459.67"), "#5=IFCUNITASSIGNMENT((#6));"], `#41=IFCPROPERTYBOUNDEDVALUE('X',$,${T}(77.),${T}(68.),$,$);`, T, range(293, 299), true);
run("bounded 68..77F vs 295..299 K", "293.15 below 295", [K, DIM, ...off("IFCREAL(1.8)", "-459.67"), "#5=IFCUNITASSIGNMENT((#6));"], `#41=IFCPROPERTYBOUNDEDVALUE('X',$,${T}(77.),${T}(68.),$,$);`, T, range(295, 299), false);
// 5. Kilogram (KILO prefix + GRAM) is 1 kg, not 1e3 or 1e-3
run("2.5 kg in KILO GRAM", "1e3 * 1e-3 = 1", ["#2=IFCSIUNIT(*,.MASSUNIT.,.KILO.,.GRAM.);", "#5=IFCUNITASSIGNMENT((#2));"], sp("IFCMASSMEASURE(2.5)"), "IFCMASSMEASURE", sv("2.5"), true);
// 6. CENTI SQUARE_METRE: 25,000 cm2 = 2.5 m2
run("25000 cm2", "25000 * 1e-4 = 2.5 m2", ["#2=IFCSIUNIT(*,.AREAUNIT.,.CENTI.,.SQUARE_METRE.);", "#5=IFCUNITASSIGNMENT((#2));"], sp("IFCAREAMEASURE(25000.)"), "IFCAREAMEASURE", sv("2.5"), true);
// 7. Cubic foot as a conversion unit on CUBIC_METRE: 100 ft3 = 2.8316846592 m3
run("100 ft3 (0.028316846592 m3)", "NIST: 1 ft3 = 0.028316846592 m3", ["#2=IFCSIUNIT(*,.VOLUMEUNIT.,$,.CUBIC_METRE.);", "#3=IFCDIMENSIONALEXPONENTS(3,0,0,0,0,0,0);", "#4=IFCMEASUREWITHUNIT(IFCVOLUMEMEASURE(0.028316846592),#2);", "#6=IFCCONVERSIONBASEDUNIT(#3,.VOLUMEUNIT.,'cubic foot',#4);", "#5=IFCUNITASSIGNMENT((#6));"], sp("IFCVOLUMEMEASURE(100.)"), "IFCVOLUMEMEASURE", sv("2.8316846592"), true);
// 8. Pound mass: 10 lb = 4.5359237 kg (factor in kg: 0.45359237 KILO GRAM)
run("10 lb (0.45359237 kg)", "NIST: 1 lb = 0.45359237 kg", ["#2=IFCSIUNIT(*,.MASSUNIT.,.KILO.,.GRAM.);", "#3=IFCDIMENSIONALEXPONENTS(0,1,0,0,0,0,0);", "#4=IFCMEASUREWITHUNIT(IFCMASSMEASURE(0.45359237),#2);", "#6=IFCCONVERSIONBASEDUNIT(#3,.MASSUNIT.,'pound',#4);", "#5=IFCUNITASSIGNMENT((#6));"], sp("IFCMASSMEASURE(10.)"), "IFCMASSMEASURE", sv("4.5359237"), true);
// 9. Rankine (conversion unit, no offset, 5/9 K): 536.67 R = 298.15 K
run("536.67 R (5/9 K, no offset)", "536.67*5/9 = 298.15 K", [K, DIM, "#4=IFCMEASUREWITHUNIT(IFCREAL(0.5555555555555556),#2);", "#6=IFCCONVERSIONBASEDUNIT(#3,.THERMODYNAMICTEMPERATUREUNIT.,'rankine',#4);", "#5=IFCUNITASSIGNMENT((#6));"], sp(`${T}(536.67)`), T, sv("298.15"), true);
for (const r of rows) console.log(`${r.ok ? "OK  " : "FAIL"} ${r.name}: want pass=${r.want}, got ${r.got}  [${r.expectNote}]`);
console.log(`${rows.filter((r) => r.ok).length}/${rows.length} as expected`);
