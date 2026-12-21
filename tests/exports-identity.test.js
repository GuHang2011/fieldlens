import { test } from "node:test";
import assert from "node:assert/strict";
import { recordsCSV } from "../src/domain.js";
import { createDemoRecords } from "../src/demo-session.js";

test("CSV appends a record ID that can be joined to a follow-up link", () => {
  const records = createDemoRecords();
  const [header, ...rows] = recordsCSV(records).split("\r\n");
  assert.ok(header.endsWith(',"区域复核意见","记录 ID"'));
  assert.equal(rows.length, records.length);
  records.forEach(({ id }, index) => assert.ok(rows[index].endsWith(`,"${id}"`)));
  assert.ok(rows[7].includes(`,"${records[6].id}",`));
});

test("CSV protects formula-like IDs and preserves quotes in both ID fields", () => {
  const record = createDemoRecords()[0];
  record.id = '=A1,"样本"';
  record.followUp.linkedRecordId = "  +A2";
  const csv = recordsCSV([record]);
  assert.ok(csv.endsWith(`,"'=A1,""样本"""`));
  assert.ok(csv.includes(`,"'  +A2",`));
});
