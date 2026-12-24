async (page) => {
  const base = "http://127.0.0.1:4176/?demo=1#history?task=today";
  const failures = [];
  const check = (ok, message) => { if (!ok) failures.push(message); };
  page.on("pageerror", (error) => failures.push(error.message));
  const focused = (selector) => page.locator(selector).evaluate((el) => el === document.activeElement);
  const csv = async () => {
    const pending = page.waitForEvent("download");
    await page.locator("#export-records").click();
    const chunks = [];
    for await (const chunk of await (await pending).createReadStream()) chunks.push(chunk);
    return Buffer.concat(chunks).toString("utf8");
  };
  const now = await page.evaluate(() => new Date(2026, 11, 31, 23, 59, 40).getTime());
  await page.clock.install({ time: now });
  await page.goto(base);
  await page.locator("#select-page").check();
  check(await page.locator('[data-details="demo-case-01"]').count() === 1, "today starts with case 01");
  // Between midnight and the next refresh the export must match the visible selection.
  await page.clock.setSystemTime(now + 25000);
  const before = await csv();
  check(before.includes("演示叶片-01.svg") && !before.includes("演示叶片-05.svg"), "midnight CSV matches the displayed selection");
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true })));
  check(await page.locator('[data-details="demo-case-05"]').count() === 1, "restored page immediately shows today's new case");
  check((await page.locator("#task-overview").innerText()).includes("已逾期 2 条"), "restored page refreshes overdue count");
  check(!await page.locator("#select-page").isChecked(), "no selection silently transfers to a different record");
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  const after = await csv();
  check(after.includes("演示叶片-05.svg") && !after.includes("演示叶片-01.svg"), "CSV follows the updated list");

  for (const selector of ['[data-record-stat="overdue"]', '[data-remove-filter="task"]', "#empty-reset"]) {
    await page.locator(selector).focus();
    await page.clock.fastForward(86400000);
    check(await focused(selector), selector + " retains focus across midnight");
  }
  await page.locator("#empty-reset").click();
  await page.locator("#next-page").click();
  const table = "#records-table .table-scroll";
  await page.locator(table).focus();
  await page.clock.fastForward(86400000);
  check(await focused(table), "keyboard paging focus survives refresh");
  await page.locator('[data-select-record="demo-case-10"]').check();
  await page.locator("#previous-page").click();
  await page.locator('[data-select-record="demo-case-01"]').check();
  await page.locator(".advanced-filters summary").click();
  const from = page.locator("#filter-from");
  await page.locator("#filter-to").fill("2026-12-31");
  await from.fill("2027-01-01");
  check((await page.locator("#records-total").innerText()).includes("共 12 条"), "reversed dates keep the prior valid range");
  check(await page.locator("#export-records").isDisabled(), "reversed range blocks export");
  await from.fill("2026-12-20");
  check((await page.locator("#records-scope").innerText()).includes("已选 2 条"), "correcting reversed dates retains cross-page selection");
  await from.focus();
  await from.press("ArrowLeft");
  await from.press("Backspace");
  check(await from.evaluate((el) => el.validity.badInput), "fixture leaves date incomplete");
  for (const selector of ["#select-page", "#select-matching", "#clear-selection", '[data-select-record="demo-case-01"]'])
    check(await page.locator(selector).isDisabled(), selector + " cannot change scope during invalid dates");
  await from.fill("2026-12-20");
  const corrected = await csv();
  check(corrected.includes("演示叶片-01.svg") && corrected.includes("演示叶片-10.svg") &&
    !corrected.includes("演示叶片-02.svg"), "corrected CSV includes only the original two selections");
  await from.fill("2026-12-31");
  check((await page.locator("#records-scope").innerText()).includes("已选 1 条"), "valid narrower dates still drop out-of-scope selections");
  await page.locator("#reset-filters").click();
  await page.locator('[data-delete="demo-case-01"]').focus();
  page.once("dialog", (dialog) => dialog.accept());
  await page.keyboard.press("Enter");
  check(await focused('[data-details="demo-case-02"]'), "local delete puts focus on the next details action");
  if (failures.length) throw Error(failures.join(" / "));
  return "PASS: midnight CSV and page restoration, safe invalid ranges with cross-page selection, keyboard refresh and deletion focus";
}
