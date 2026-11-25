async (page) => {
  const ok = (value, message) => { if (!value) throw Error(message); };
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("http://127.0.0.1:4176/#workspace");
  await page.locator("#sample-top").click();
  await page.locator("#save").click();
  await page.getByRole("button", { name: "检测记录", exact: true }).click();
  await page.locator("[data-details]").click();
  const note = '核对A\n\n补拍B <说明> & "原文"';
  await page.locator('[data-region-note="0"]').fill(note);
  await page.locator("#save-review").click();
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("fieldlens.history"))[0]);
  await page.locator("#report-records").click();
  const noteCell = page.locator(".report-record tbody tr").first().locator("td").last();
  ok((await noteCell.innerText()).includes(note), "report preview must retain regional note line breaks, blank lines and literal text");
  await page.emulateMedia({ media: "print" });
  ok((await noteCell.innerText()).includes(note), "print layout must retain regional note line breaks and blank lines");
  await page.emulateMedia({ media: "screen" });
  for (const width of [320, 390, 1440]) {
    await page.setViewportSize({ width, height: 1000 });
    ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `report text fits ${width}px viewport`);
  }
  await page.locator(".report-dialog [data-close]").click();
  const upload = async (records) => {
    await page.locator("#backup-file").setInputFiles({
      name: "identifier-test.json", mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify({ application: "禾镜 FieldLens", schemaVersion: 1, records })),
    });
    await page.locator("#backup-dialog").waitFor({ state: "visible" });
  };
  const bad = ["\r", "\u0000", "\u007f"].map((value, i) => ({ ...saved, id: `import${value}record`, name: `invalid-${i}.png` }));
  await upload(bad);
  ok((await page.locator("#backup-dialog .dialog-body > p").first().innerText()).includes("无效 3 条"), "invalid identifiers are clearly excluded in import preview");
  ok(await page.locator("#backup-confirm").isDisabled(), "an invalid-only backup cannot be merged");
  await page.locator("#backup-close").click();
  const good = { ...saved, id: '记录-🌾-&<>"\'é', name: "合法Unicode记录.png" };
  await upload([...bad, good]);
  ok((await page.locator("#backup-count").innerText()).includes("2 / 30"), "mixed backup adds only the valid record");
  await page.locator("#backup-confirm").click();
  const row = page.locator("#records-table tbody tr").filter({ hasText: good.name });
  await row.locator("[data-details]").click();
  ok(await page.locator("#record-dialog").evaluate((element) => element.open), "valid Unicode identifier opens its own details");
  await page.locator("#record-notes").fill("导入后更新");
  await page.locator("#save-review").click();
  const pending = page.waitForEvent("download");
  await row.locator("[data-json]").click();
  const stream = await (await pending).createReadStream();
  const chunks = [];
  for await (const chunk of stream) chunks.push(chunk);
  const report = JSON.parse(Buffer.concat(chunks).toString("utf8"));
  ok(report.id === good.id && report.notes === "导入后更新", "actual JSON export preserves the valid identifier and edits");
  page.once("dialog", (dialog) => dialog.accept());
  await row.locator("[data-delete]").click();
  const remaining = await page.evaluate(() => JSON.parse(localStorage.getItem("fieldlens.history")));
  ok(remaining.length === 1 && remaining[0].id === saved.id, "valid imported record can be deleted without affecting existing data");
  ok(!errors.length, errors.join("; "));
  return "PASS: report preview and print preserve regional note lines; invalid backup IDs are rejected while valid Unicode IDs retain detail/save/JSON/delete actions; reports fit three widths";
}
