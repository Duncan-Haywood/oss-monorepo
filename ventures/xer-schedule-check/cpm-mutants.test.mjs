// Three seeded bugs the 2026-11-28 quality audit found surviving every test
// (portfolio/quality/audits/2026-11-28-xer-schedule-check.json, defect 2):
//   - DCMA point 12's pass margin (moved >= 600 - 1 widened to 600 - 300);
//   - the SF backward lag (lc.subWork(lf, lag) -> lc.subWork(lf, 0));
//   - the start-float branch of the float type (FT_SF read as finish float).
// Each test below is worked by hand on a Mon-Fri, 8 h calendar, so a reader
// can check the expected numbers without the engine.
import { test } from "node:test";
import assert from "node:assert/strict";
import { parseXer } from "./xer.mjs";
import { schedule } from "./cpm.mjs";
import { assess } from "./dcma.mjs";

const WEEK = "(0||CalendarData()((0||DaysOfWeek()((0||1()())(0||2()((0||0(s|08:00|f|12:00)())(0||1(s|13:00|f|17:00)())))(0||3()((0||0(s|08:00|f|12:00)())(0||1(s|13:00|f|17:00)())))(0||4()((0||0(s|08:00|f|12:00)())(0||1(s|13:00|f|17:00)())))(0||5()((0||0(s|08:00|f|12:00)())(0||1(s|13:00|f|17:00)())))(0||6()((0||0(s|08:00|f|12:00)())(0||1(s|13:00|f|17:00)())))(0||7()())))))";

function xer(tasks, preds = [], floatType = "FT_FF", rsrc = null, dataDate = "2025-12-01 00:00") {
  const tables = {
    PROJECT: [{ proj_id: "1", proj_short_name: "T", clndr_id: "C1", last_recalc_date: dataDate, plan_start_date: "2025-12-01 00:00", plan_end_date: "" }],
    CALENDAR: [{ clndr_id: "C1", default_flag: "Y", clndr_name: "Standard", day_hr_cnt: 8, clndr_data: WEEK }],
    SCHEDOPTIONS: [{ schedoptions_id: "1", proj_id: "1", sched_float_type: floatType, sched_calendar_on_relationship_lag: "rcal_Predecessor", sched_retained_logic: "Y", sched_progress_override: "N" }],
    TASK: tasks,
    TASKPRED: preds,
    ...(rsrc ? { TASKRSRC: rsrc } : {}),
  };
  if (!preds.length) delete tables.TASKPRED;
  const lines = ["ERMHDR\t20.12\t2025-12-01\tProject\tadmin\tAdmin\tdb\tProject Management\tUSD"];
  for (const [name, rows] of Object.entries(tables)) {
    const fields = [...new Set(rows.flatMap((r) => Object.keys(r)))];
    lines.push(`%T\t${name}`, `%F\t${fields.join("\t")}`);
    for (const r of rows) lines.push(`%R\t${fields.map((f) => r[f] ?? "").join("\t")}`);
  }
  lines.push("%E");
  return parseXer(lines.join("\r\n"));
}
const task = (id, hours) => ({
  task_id: id, proj_id: "1", wbs_id: "10", clndr_id: "C1", task_type: "TT_Task", status_code: "TK_NotStart",
  task_code: `A${id}`, task_name: `Activity ${id}`, remain_drtn_hr_cnt: hours, target_drtn_hr_cnt: hours,
});
const link = (id, succ, pred, type = "PR_FS", lagHours = 0) => ({ task_pred_id: id, task_id: succ, pred_task_id: pred, proj_id: "1", pred_proj_id: "1", pred_type: type, lag_hr_cnt: lagHours });
const tfDays = (x, id) => schedule(x).tasks.get(id).tf / 8;

test("DCMA 12: a 600-day delay that moves the finish only 590 days fails the critical path test", () => {
  // A1 (10 d) SS A2 (20 d): A2 finishes the project and A1 drives it through
  // the SS link, so A1 is the first open activity on the driving path. 600
  // more days on A1 leave A2 where it is and make A1 finish on day 610, 590
  // days past the old finish of day 20: the path is not carrying the delay.
  const c = assess(xer([task("1", 80), task("2", 160)], [link("1", "2", "1", "PR_SS")])).checks.find((k) => k.id === 12);
  assert.equal(c.items[0].code, "A1");
  assert.equal(c.value, 590);
  assert.equal(c.pass, false);
});

test("DCMA 12: a plain finish-to-start chain carries the full 600 days and passes", () => {
  const c = assess(xer([task("1", 80), task("2", 160)], [link("1", "2", "1")])).checks.find((k) => k.id === 12);
  assert.equal(c.value, 600);
  assert.equal(c.pass, true);
});

test("SF lag counts back from the successor's late finish in the backward pass", () => {
  // A3 (20 d) finishes the project on day 20. A1 (5 d) SF+10 d A2 (5 d):
  // A2 has no successor, so its late finish is day 20; A1's start plus the
  // 10-day lag must not pass it, so A1 starts by day 10: 10 days of float
  // against an early start of day 0. Dropping the lag would leave only A1's
  // own bound (finish by day 20, start by day 15): 15 days.
  const x = xer([task("1", 40), task("2", 40), task("3", 160)], [link("1", "2", "1", "PR_SF", 80)], "FT_SF");
  assert.equal(tfDays(x, "1"), 10);
});

test("float type: FT_SF reads start float where it differs from finish float", () => {
  // Data date Mon 8 Dec. A1 is under way with no remaining duration, but its
  // labour row still has three days of work (restart Mon 8 Dec 08:00, reend
  // Wed 10 Dec 17:00), so its late start sits three working days before its
  // late finish. A2 (10 d) finishes the project on Fri 19 Dec 17:00, which is
  // A1's late finish. Finish float: Mon 8 to Fri 19 = 10 days. Start float:
  // late start Wed 17 Dec 08:00 less early start Mon 8 Dec 08:00 = 7 days.
  const tasks = [
    { ...task("1", 0), status_code: "TK_Active", act_start_date: "2025-12-01 08:00", target_drtn_hr_cnt: 64 },
    task("2", 80),
  ];
  const rsrc = [{ taskrsrc_id: "1", task_id: "1", proj_id: "1", rsrc_id: "1", restart_date: "2025-12-08 08:00", reend_date: "2025-12-10 17:00" }];
  const at = (ft) => tfDays(xer(tasks, [], ft, rsrc, "2025-12-08 08:00"), "1");
  assert.equal(at("FT_FF"), 10);
  assert.equal(at("FT_SF"), 7);
  assert.equal(at("FT_SmallestFloat"), 7);
});
