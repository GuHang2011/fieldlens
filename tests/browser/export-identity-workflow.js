async (page) => {
  const check = (condition, message) => { if (!condition) throw Error(message); };
  const download = async (selector) => {
    const ready = page.waitForEvent("download");
    await page.locator(selector).click();
    const file = await ready;
    const chunks = [];
    for await (const chunk of await file.createReadStream()) chunks.push(chunk);
    return { name: file.suggestedFilename(), bytes: Buffer.concat(chunks) };
  };
  const base = "http://127.0.0.1:4176/";
  await page.goto(base + "?demo=1#history");
  for (const id of ["demo-case-01", "demo-case-02"]) {
    const file = await download(`[data-json="${id}"]`);
    check(JSON.parse(file.bytes).id === id, "JSON matches the selected record");
    check(file.name === `fieldlens-${id}.json`, "demo record number survives download");
  }

  await page.locator('[data-select-record="demo-case-07"]').check();
  await page.locator('[data-select-record="demo-case-08"]').check();
  const csv = (await download("#export-records")).bytes.toString("utf8");
  const [header, original, followUp, extra] = csv.split("\r\n");
  check(header.endsWith(',"记录 ID"') && !extra, "selected CSV contains the record ID column and only two rows");
  check(original.endsWith(',"demo-case-07"') && followUp.endsWith(',"demo-case-08"'), "each row identifies its record");
  check(followUp.includes(',"demo-case-07",'), "the follow-up can be matched to its linked record");

  await page.locator('[data-view="workspace"]').click();
  await page.locator("#sample-top").click();
  const pngNames = new Set();
  for (const threshold of [50, 99]) {
    await page.locator("#threshold").evaluate((el, value) => {
      el.value = value;
      el.dispatchEvent(new Event("input", { bubbles: true }));
    }, threshold);
    const json = await download("#export");
    const record = JSON.parse(json.bytes);
    check(record.threshold === threshold / 100, "JSON uses the displayed threshold");
    check(record.detections.length === (threshold === 50 ? 3 : 0), "filtered results match the threshold");
    check(json.name === `fieldlens-${record.id}.json`, "workspace JSON keeps its full ID");
    const row = (await download("#export-csv")).bytes.toString("utf8");
    check(row.endsWith(`,"${record.id}"`), "workspace CSV and JSON use the same identity");
    const png = await download("#export-image");
    check(png.name === `fieldlens-${record.id}-annotated.png`, "PNG and JSON share the same ID");
    check(png.bytes.subarray(1, 4).toString() === "PNG", "real PNG file downloaded");
    check(png.bytes.readUInt32BE(16) === record.width && png.bytes.readUInt32BE(20) === record.height + 60, "image includes the annotation footer");
    pngNames.add(png.name);
  }
  check(pngNames.size === 2, "threshold changes produce distinct downloads");

  await page.goto(base + "#history");
  const ids = ["/", ":"].map((separator) => "叶".repeat(93) + separator + "🌾");
  await page.evaluate((ids) => {
    const records = ids.map((id) => ({
      id, name: "旧记录.png", mode: "demo", date: new Date().toISOString(),
      threshold: 0.5, detections: [],
    }));
    localStorage.setItem("fieldlens.history", JSON.stringify(records));
  }, ids);
  await page.reload();
  const names = new Set();
  for (const id of ids) {
    const file = await download(`[data-json="${id}"]`);
    check(JSON.parse(file.bytes).id === id, "original imported ID remains intact in JSON");
    check(Buffer.byteLength(file.name) <= 255 && /^fieldlens-[\p{L}\p{N}_-]+\.json$/u.test(file.name), "imported ID maps to a portable filename");
    names.add(file.name);
  }
  check(names.size === 2, "IDs with matching long prefixes remain distinguishable");
  return "PASS: JSON, PNG and CSV downloads preserve demo numbers, thresholds and selected follow-up links";
}
