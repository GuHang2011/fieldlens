async (page) => {
  const ok = (value, message) => { if (!value) throw Error(message); };
  const nav = (view) => page.locator(`[data-view="${view}"]`).click();
  const read = (id) => page.evaluate((key) =>
    JSON.parse(localStorage.getItem("fieldlens.history")).find((r) => !key || r.id === key), id);
  const threshold = (value) => page.locator("#threshold").evaluate((input, n) => {
    input.value = String(n);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  }, value);
  const edit = async (id, fields) => {
    await nav("history");
    await page.locator(`[data-details="${id}"]`).click();
    if (fields.notes) await page.locator("#record-notes").fill(fields.notes);
    if (fields.reviewed) await page.locator("#record-reviewed").check();
    if (fields.plot) {
      await page.locator("#detail-tab-sample").click();
      await page.locator("#detail-plot").fill(fields.plot);
    }
    await page.locator("#save-review").click();
    await nav("workspace");
  };
  const reload = async (accept) => {
    page.once("dialog", (dialog) => accept ? dialog.accept() : dialog.dismiss());
    await page.locator("#reload-workspace-record").click();
  };
  const conflict = page.locator("#workspace-conflict");
  const notes = page.locator("#inspection-note");
  const save = page.locator("#save");
  const plot = page.locator("#workspace-plot");
  await page.goto("http://127.0.0.1:4176/#workspace");
  await page.locator("#sample-top").click();
  await notes.fill("原始记录");
  await save.click();
  const { id } = await read();
  await notes.fill("工作台未保存的备注");
  await edit(id, { notes: "复核人员的新备注" });
  ok(await conflict.isVisible() && await save.isDisabled(), "a same-tab note conflict blocks stale updates");
  ok((await read()).notes === "复核人员的新备注", "the review remains saved");
  await reload(false);
  ok(await notes.inputValue() === "工作台未保存的备注", "cancelling reread keeps the draft");
  const download = page.waitForEvent("download");
  await page.locator("#export").click();
  const stream = await (await download).createReadStream();
  const parts = [];
  for await (const chunk of stream) parts.push(chunk);
  ok(JSON.parse(Buffer.concat(parts).toString()).notes === "工作台未保存的备注", "draft remains exportable");
  await reload(true);
  ok(await notes.inputValue() === "复核人员的新备注" && await conflict.isHidden(), "reread restores the saved note");

  await page.locator(".sample-details summary").click();
  await page.locator("#workspace-crop").fill("玉米");
  await edit(id, { plot: "西区", reviewed: true });
  ok(await conflict.isHidden() && await save.isEnabled(), "disjoint sample and review changes can be saved");
  ok(await plot.inputValue() === "西区" && await page.locator("#workspace-crop").inputValue() === "玉米", "disjoint fields merge");
  await save.click();
  const merged = await read();
  ok(merged.reviewed && merged.sample.crop === "玉米" && merged.sample.plot === "西区", "saving the merged draft retains the review");
  await page.locator(".sample-details summary").click();
  await plot.fill("东区");
  await edit(id, { plot: "北区" });
  ok(await conflict.isVisible() && await save.isDisabled() && await plot.inputValue() === "东区", "same sample field is protected");
  await reload(true);
  ok(await plot.inputValue() === "北区", "reread restores the new plot");
  await notes.fill("一致的备注");
  await edit(id, { notes: "一致的备注" });
  ok(await conflict.isHidden() && await save.isDisabled(), "identical concurrent edits need no resolution");

  await threshold(60);
  await save.click();
  await notes.fill("另一阈值版本的草稿");
  await edit(id, { notes: "原阈值版本的新备注" });
  ok(await conflict.isHidden() && await save.isEnabled(), "a change to another threshold leaves this draft editable");
  await threshold(50);
  ok(await conflict.isVisible() && await save.isDisabled(), "the affected threshold cannot overwrite a same-tab review");
  ok((await read(id)).notes === "原阈值版本的新备注", "the affected record retains its new note");
  return "PASS: same-tab review conflicts, export and reread, disjoint sample changes, matching edits and threshold isolation";
}
