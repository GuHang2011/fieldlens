async (page) => {
  const ok = (value, message) => { if (!value) throw Error(message); };
  await page.goto("http://127.0.0.1:4176/?demo=1#history");
  await page.locator("#compare-records").click();
  const first = page.locator("#compare-a"), second = page.locator("#compare-b");
  const labels = await first.locator("option").allTextContents();
  ok(labels.length === 12 && new Set(labels).size === 12, "all twelve demo records must be distinguishable");
  await second.selectOption("demo-case-05");
  await page.locator("#same-plot").check();
  const options = () => second.locator("option").evaluateAll(nodes => nodes.map(node => node.value));
  ok((await options()).join() === "demo-case-02,demo-case-07,demo-case-08", "only other records in A");
  await first.selectOption("demo-case-04");
  ok((await options()).join() === "demo-case-03,demo-case-09,demo-case-10", "changing first record switches to B");
  ok((await page.locator("#plot-hint").textContent()).includes("教学示范区 B"), "scope names the first record's plot");
  await second.selectOption("demo-case-10");
  await page.locator("#same-plot").uncheck();
  ok(await second.inputValue() === "demo-case-10" && (await options()).length === 12, "retain valid selection when expanding");
  for (const width of [320, 390, 651, 1440]) {
    await page.setViewportSize({width, height:820});
    ok(await page.locator(".inspection-dialog .dialog-body").evaluate(el => el.scrollWidth <= el.clientWidth + 1), "comparison fits " + width);
  }
  await page.locator(".inspection-dialog [data-close]").click();
  for (const id of ["demo-case-01", "demo-case-03"]) await page.locator('[data-select-record="' + id + '"]').check();
  await page.locator("#compare-records").click();
  await page.locator("#same-plot").check();
  ok(await second.isDisabled() && (await page.locator("#compare-content").innerText()).includes("同一地块"), "selected scope has no match");
  await page.locator("#same-plot").uncheck();
  ok((await options()).length === 2 && await second.inputValue() === "demo-case-03", "recovery respects checked records");
  await page.locator(".inspection-dialog [data-close]").click();
  await page.locator("#report-records").click();
  const text = await page.locator(".report-paper").innerText();
  ok(text.includes("demo-case-01") && text.includes("demo-case-03") && !text.includes("demo-case-02"), "print only selected IDs");
  return "PASS: unique labels, same plot, scope isolation, recovery, narrow dialogs and report IDs";
}
