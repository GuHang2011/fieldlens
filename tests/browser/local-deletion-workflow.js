async (page) => {
  const ok = (value, message) => { if (!value) throw Error(message); };
  const base = "http://127.0.0.1:4176/";
  const navigate = (view) => page.locator(`[data-view="${view}"]`).click();
  const threshold = (value) => page.locator("#threshold").evaluate((input, next) => {
    input.value = String(next);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  }, value);
  await page.goto(base + "#workspace");
  await page.locator("#sample-top").click();
  await page.locator("#save").click();
  const original = await page.evaluate(() => JSON.parse(localStorage.getItem("fieldlens.history"))[0]);
  await threshold(60);
  await page.locator("#save").click();
  await page.locator("#inspection-note").fill("删除后仍需保留的草稿");
  await navigate("history");
  page.once("dialog", dialog => dialog.accept());
  await page.locator(`[data-delete="${original.id}"]`).click();
  await navigate("workspace");
  ok(await page.locator("#workspace-conflict").isHidden(), "deleting another threshold variant leaves the current one usable");
  await threshold(50);
  ok(await page.locator("#save").isDisabled(), "same-tab deletion must prevent recreating an old threshold variant");
  ok((await page.locator("#workspace-conflict").textContent()).includes("已删除"), "deleted result explains its state");
  ok(await page.locator("#reload-workspace-record").isHidden(), "deleted result cannot be reread");
  ok(await page.locator("#inspection-note").inputValue() === "删除后仍需保留的草稿", "deletion retains the workspace draft");
  const download = page.waitForEvent("download");
  await page.locator("#export").click();
  const stream = await (await download).createReadStream();
  let content = "";
  for await (const chunk of stream) content += chunk.toString();
  ok(JSON.parse(content).notes === "删除后仍需保留的草稿", "deleted result remains exportable");
  await navigate("history");
  await navigate("workspace");
  ok(await page.locator("#save").isDisabled(), "deletion protection survives navigation");
  await threshold(60);
  await navigate("history");
  page.once("dialog", dialog => dialog.accept());
  await page.locator("#clear").click();
  await navigate("workspace");
  ok(await page.locator("#save").isDisabled(), "clearing records also prevents stale-result recreation");
  await page.locator("#sample-top").click();
  await page.locator("#save").click();
  ok(await page.evaluate(() => JSON.parse(localStorage.getItem("fieldlens.history")).length) === 1, "new detection can be saved after clearing");
  ok(await page.locator("#workspace-conflict").isHidden(), "new detection has no stale deletion conflict");

  // A failed delete must not freeze the still-saved result.
  await page.evaluate(() => {
    window.originalSetItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === "fieldlens.history") throw new DOMException("Storage unavailable", "QuotaExceededError");
      return window.originalSetItem.call(this, key, value);
    };
  });
  try {
    await navigate("history");
    page.once("dialog", dialog => dialog.accept());
    await page.locator("[data-delete]").click();
    ok(await page.locator("[data-details]").count() === 1, "failed deletion retains the saved record");
    await navigate("workspace");
    await page.locator("#inspection-note").fill("存储恢复后的修改");
    ok(await page.locator("#workspace-conflict").isHidden(), "failed deletion does not create a false conflict");
    ok(await page.locator("#save").isEnabled(), "failed deletion leaves the current result editable");
  } finally {
    await page.evaluate(() => { Storage.prototype.setItem = window.originalSetItem; delete window.originalSetItem; });
  }
  await page.locator("#save").click();
  ok(await page.evaluate(() => JSON.parse(localStorage.getItem("fieldlens.history"))[0].notes) === "存储恢复后的修改", "saving resumes after storage recovers");
  return "PASS: same-tab delete and clear protect all saved threshold variants, preserve exportable drafts, allow fresh results and avoid false conflicts on storage failure";
}
