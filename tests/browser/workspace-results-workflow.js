async (page) => {
  const failures = [];
  const check = (ok, message) => { if (!ok) failures.push(message); };
  const click = (id) => page.locator(id).click();
  page.on("pageerror", error => failures.push(error.message));
  await page.goto("http://127.0.0.1:4176/?demo=1#history");
  await page.locator("[data-details]").first().waitFor();
  check(await page.evaluate(() => {
    document.querySelector("[data-view=workspace]").click();
    return location.hash === "#workspace" &&
      document.querySelector("[data-view=workspace]").getAttribute("aria-current") === "page" &&
      document.querySelectorAll(".workspace-overview [data-count]").length === 4;
  }), "menu updates URL, active page and counters together");
  await click("#sample-top");
  await page.locator("#specimen").evaluate(img => img.decode());
  for (const width of [320, 360, 390, 651, 740, 860, 1024, 1280, 1600]) {
    await page.setViewportSize({ width, height: 800 });
    check(await page.locator(".export-options button").evaluateAll(buttons =>
      buttons.length === 4 && buttons.every(button => button.scrollWidth <= button.clientWidth + 1)),
      "export controls fit at " + width);
    check(await page.locator(".workspace-grid .panel-heading h2").evaluateAll(headings =>
      headings.every(h => h.getBoundingClientRect().height < 40)), "workspace titles fit at " + width);
  }
  await page.setViewportSize({ width: 360, height: 800 });
  const inView = (selector) => page.locator(selector).evaluate(el => {
    const rect = el.getBoundingClientRect();
    return rect.top >= 0 && rect.bottom <= innerHeight;
  });
  await click('[data-result="1"]');
  check(await inView("#dropzone"), "mobile tap reveals the preview");
  check((await page.locator(".detection-box.selected text").textContent()).includes("87.3%"),
    "preview confidence matches result list precision");
  const shortcuts = page.locator("#region-navigation");
  if (await shortcuts.isVisible()) {
    await click("#next-region");
    check(await page.locator('[data-result="2"]').getAttribute("aria-pressed") === "true", "next region");
    await click("#previous-region");
    await click("#back-to-results");
    check(await inView('[data-result="1"]') && await page.locator('[data-result="1"]:focus').count(), "return to focused row");
    await click("#show-boxes");
    check(await shortcuts.isHidden(), "hide image shortcuts when boxes are hidden");
    await click("#show-boxes");
  } else failures.push("missing region navigation");
  await page.locator("#inspection-note").fill("保留备注");
  await click("#detect");
  await click("#cancel-detection");
  await page.locator("#error").waitFor();
  check(await page.locator("#export").isDisabled(), "cancelled detection cannot be exported as new");
  const restore = page.locator("#restore-result");
  if (await restore.isVisible()) {
    await restore.click();
    check(await page.locator(".detection-box").count() === 3 && await page.locator("#inspection-note").inputValue() === "保留备注",
      "restore previous result and notes after cancellation");
  } else failures.push("cancel loses earlier result");

  await page.route("**/api/health", r => r.fulfill({ json: { ready: true, model: "fixture.pt" } }));
  const detections = Array.from({ length: 80 }, (_, i) => ({
    label: "区域 " + (i + 1), confidence: 0.91, box: [0.1, 0.2, 0.5, 0.7],
  }));
  let fail = false;
  await page.route("**/api/detect", r => r.fulfill(fail
    ? { status: 503, json: { error: "模型服务繁忙" } }
    : { json: { detections, model: "original.pt" } }));
  await page.goto("http://127.0.0.1:5176/#workspace");
  await page.locator("#file-input").setInputFiles("docs/mobile.png");
  await click("#detect");
  const last = page.locator('[data-result="79"]');
  await last.waitFor();
  check(await page.locator(".result-list").evaluate(list =>
    list.clientHeight <= 400 && list.scrollHeight > list.clientHeight), "80 rows stay in a bounded list");
  await last.focus();
  await last.press("Enter");
  check(await last.evaluate(el => el === document.activeElement &&
    el.getBoundingClientRect().bottom <= el.parentElement.getBoundingClientRect().bottom + 1),
    "keyboard selection preserves list position");
  await page.locator("#inspection-note").fill("现场备注");
  await click("#save");
  const current = () => page.evaluate(() => JSON.parse(localStorage.getItem("fieldlens.history")));
  const original = (await current())[0];
  await page.locator("#threshold").press("ArrowRight");
  check(await page.locator("#save").isDisabled(), "changed threshold requires a new run");
  if (await restore.isVisible()) {
    await restore.click();
    check(await page.locator("#threshold").inputValue() === "50" && await last.isVisible(), "restore original threshold");
    await page.locator("#inspection-note").fill("现场备注已更新");
    fail = true;
    await click("#detect");
    await page.locator("#error").waitFor();
    check(await page.locator("#save").isDisabled(), "failed run cannot be saved");
    await restore.click();
    await click("#save");
    const records = await current();
    check(records.length === 1 && records[0].id === original.id && records[0].date === original.date &&
      records[0].model === "original.pt" && records[0].notes === "现场备注已更新" && records[0].detections.length === 80,
      "retry recovery keeps result identity, model and edited notes");
    await click("#detect");
    await page.locator("#error").waitFor();
    await click("#reset-image");
    check(await restore.isHidden(), "clearing the image clears recovery");
  } else failures.push("threshold change loses earlier inference");
  if (failures.length) throw Error(failures.join(" / "));
  return "PASS: menu state, responsive exports, mobile region navigation, long lists and prior-result recovery";
}
