import test from "node:test";
import assert from "node:assert/strict";
import { summarizeRecords } from "../src/dashboard.js";
import { compareFollowUp, filterRecords } from "../src/domain.js";

const sample = (id, dueDate, status = "pending") => ({
  id,
  date: new Date(2026, 11, 19, 9).toISOString(),
  mode: "demo",
  name: "叶片",
  detections: [],
  sample: { plot: "北棚" },
  followUp: { status, dueDate, reason: "补拍叶背", note: "检查叶尖" },
});

test("dashboard shows urgent tasks before the five-row cutoff without reordering records", () => {
  const records = [
    sample("undated", ""),
    ...[20, 21, 22, 23, 24, 18, 19].map((d) => sample(d, `2026-12-${d}`)),
    sample("closed", "2026-12-16", "done"),
    sample("second", "2026-12-19"),
  ];
  const result = summarizeRecords(records, { now: new Date(2026, 11, 19, 12) });
  assert.equal(result.overdue, 1);
  assert.deepEqual(result.tasks.map((r) => r.id), [18, 19, "second", 20, 21, 22, 23, 24, "undated"]);
  assert.deepEqual(result.records, records);
  assert.equal(records[0].id, "undated");
});

test("a late scheduled date still comes before unscheduled and closed records", () => {
  const tasks = [sample("closed", "", "done"), sample("undated", ""), sample("late", "9999-12-31")];
  assert.deepEqual(tasks.sort(compareFollowUp).map((r) => r.id), ["late", "undated", "closed"]);
});

test("search combines follow-up reasons and notes with region notes and active filters", () => {
  const record = { ...sample("one", "2026-12-19"), regionReviews: [{ note: "留意 B3" }] };
  const previous = { ...record, followUp: null, regionReviews: [] };
  const query = "北棚 补拍 叶尖 ｂ３";
  assert.deepEqual(filterRecords([previous, record], { query, task: "pending" }), [record]);
  assert.deepEqual(filterRecords([record], { query, task: "done" }), []);
  assert.deepEqual(filterRecords([previous], { query: "undefined" }), []);
});
