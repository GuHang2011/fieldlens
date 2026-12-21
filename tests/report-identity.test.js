import test from "node:test";
import assert from "node:assert/strict";
import { createDemoRecords } from "../src/demo-session.js";
import { reportHTML } from "../src/inspection-tools.js";
import { followUpFields } from "../src/record-fields.js";

test("reports identify the current and linked record and distinguish entry from capture time", () => {
  const record = createDemoRecords()[7];
  record.id = "id<&>";
  record.followUp.linkedRecordId = "link<&>";
  record.sample.timeSource = "entry";
  const html = reportHTML([record]);
  assert.match(html, /id&lt;&amp;&gt;/);
  assert.match(html, /link&lt;&amp;&gt;/);
  assert.match(html, /录入时间/);
  assert.doesNotMatch(html, /<dt>采集时间<\/dt>/);
  record.sample.timeSource = "user";
  assert.match(reportHTML([record]), /<dt>采集时间<\/dt>/);
});

test("linked record options distinguish duplicate samples, times and filenames without rendering HTML", () => {
  const records = createDemoRecords().slice(0, 2);
  for (const r of records) r.name = "<same>.jpg";
  const html = followUpFields(null, records, "current");
  const labels = [...html.matchAll(/<option value="demo-case-\d+"[^>]*>([^<]*)<\/option>/g)].map(m => m[1]);
  assert.equal(new Set(labels).size, 2);
  assert.ok(labels.every(label => label.includes("&lt;same&gt;.jpg")));
});
