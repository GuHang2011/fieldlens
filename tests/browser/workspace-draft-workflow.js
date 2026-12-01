async (page) => {
  const base = "http://127.0.0.1:4176/";
  const failures = [], errors = [];
  const check = (value, message) => { if (!value) failures.push(message); };
  const browser = page.context().browser();
  const navigate = async (p, view) => {
    await p.locator(`[data-view="${view}"]`).click();
    await p.waitForFunction((view) => document.querySelector(`[data-view="${view}"]`).getAttribute("aria-current") === "page", view);
  };
  const openSample = async (p) => {
    if (!(await p.locator(".sample-details").evaluate((el) => el.open)))
      await p.locator(".sample-details > summary").click();
  };
  const partial = async (p) => {
    await openSample(p);
    const date = p.locator('[data-sample="collectedAt"]');
    await date.focus();
    await date.press("ArrowLeft");
    await date.press("Backspace");
    if (!(await date.evaluate((el) => el.validity.badInput && !el.value)))
      throw Error("native incomplete collection-time fixture failed");
    return date.elementHandle();
  };
  const upload = async (p, valid = false) => {
    const chooser = p.waitForEvent("filechooser");
    await p.locator("#upload").click();
    await (await chooser).setFiles({
      name: valid ? "new-leaf.png" : "damaged.png", mimeType: "image/png",
      buffer: valid
        ? Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=", "base64")
        : Buffer.from("damaged image content"),
    });
    await p.waitForFunction((success) => success
      ? document.querySelector("#file-name").textContent === "new-leaf.png"
      : document.querySelector("#toast").textContent.includes("图片无法读取"), valid);
  };
  const setup = async (p) => {
    p.on("pageerror", (error) => errors.push(error.message));
    await p.goto(base + "#workspace");
    await p.locator("#sample-top").click();
    await openSample(p);
    await p.locator("#workspace-plot").fill("原地块");
    await p.locator("#save").click();
    return p.evaluate(() => JSON.parse(localStorage.getItem("fieldlens.history"))[0]);
  };
  const downloadJSON = async (p) => {
    const pending = p.waitForEvent("download");
    await p.locator("#export").click();
    const stream = await (await pending).createReadStream();
    const parts = []; for await (const chunk of stream) parts.push(chunk);
    return JSON.parse(Buffer.concat(parts).toString("utf8"));
  };

  for (const action of ["failed-upload", "mode", "navigation", "detection", "demo"]) {
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
    try {
      const p = await context.newPage();
      const original = await setup(p);
      const dateNode = await partial(p);
      check(await p.locator("#save").isEnabled(), `${action}: an incomplete date is an unsaved edit, even before another field changes`);
      await p.locator("#workspace-plot").fill("B区新采集地块");
      await p.locator("#workspace-crop").fill("番茄");
      await p.locator("#workspace-batch").fill("十二月巡检");
      await p.locator("#inspection-note").fill("尚未保存的现场备注");
      const image = await p.locator("#specimen").getAttribute("src");
      if (action === "failed-upload") await upload(p);
      else if (action === "mode") await p.locator("#mode").selectOption("model");
      else if (action === "navigation") {
        await navigate(p, "history");
        await navigate(p, "workspace");
      } else if (action === "detection") {
        await p.locator("#detect").click();
        await p.waitForFunction(() => !document.querySelector("#cancel-detection") && !document.querySelector("#export").disabled);
      } else {
        await navigate(p, "demo");
        await p.locator('[data-demo-go="workspace"]').first().click();
        await openSample(p);
        check(await p.locator("#workspace-plot").inputValue() === "", "demo starts with its own sample rather than the personal draft");
        check(await p.locator('[data-sample="collectedAt"]').evaluate((el) => !el.validity.badInput), "demo starts with a complete collection time");
        await p.locator("#workspace-plot").fill("演示区地块");
        await partial(p);
        await p.locator("#demo-exit").click();
      }
      check(await dateNode.evaluate((el) => el.isConnected && el.validity.badInput), `${action}: the same native date editor retains incomplete segments`);
      check(await p.locator("#workspace-plot").inputValue() === "B区新采集地块" && await p.locator("#workspace-crop").inputValue() === "番茄" && await p.locator("#workspace-batch").inputValue() === "十二月巡检", `${action}: legal sample fields survive while the date is incomplete`);
      check(await p.locator("#inspection-note").inputValue() === "尚未保存的现场备注", `${action}: notes remain intact`);
      check(await p.locator("#specimen").getAttribute("src") === image, `${action}: the original image is retained`);
      check(await p.locator(".sample-details").evaluate((el) => el.open), `${action}: incomplete sample fields remain expanded`);
      await openSample(p);
      if (action !== "mode" && await p.locator('[data-sample="collectedAt"]').evaluate((el) => el.validity.badInput)) {
        const beforeSave = await p.evaluate(() => localStorage.getItem("fieldlens.history"));
        const downloads = [];
        const onDownload = (download) => downloads.push(download.suggestedFilename());
        p.on("download", onDownload);
        for (const id of ["save", "export", "export-csv", "export-image"]) await p.locator("#" + id).click();
        p.off("download", onDownload);
        check(!downloads.length && await p.evaluate(() => localStorage.getItem("fieldlens.history")) === beforeSave, `${action}: incomplete dates still block saving and all exports after redraw`);
      }
      await p.locator('[data-sample="collectedAt"]').fill("2026-12-01T10:45");
      if (action !== "mode") {
        const exported = await downloadJSON(p);
        check(exported.sample.plot === "B区新采集地块" && exported.sample.crop === "番茄" && exported.sample.batch === "十二月巡检" && exported.notes === "尚未保存的现场备注", `${action}: corrected draft exports the actual fields`);
        const iso = await p.evaluate(() => new Date("2026-12-01T10:45").toISOString());
        check(exported.sample.collectedAt === iso && exported.sample.timeSource === "user", `${action}: corrected collection time exports accurately`);
        await p.locator("#save").click();
        const saved = await p.evaluate((id) => JSON.parse(localStorage.getItem("fieldlens.history")).find((record) => record.id === id), exported.id);
        check(saved?.sample.plot === "B区新采集地块" && saved?.sample.collectedAt === iso, `${action}: corrected draft saves successfully`);
        if (action === "navigation") {
          await partial(p);
          await navigate(p, "history");
          await navigate(p, "workspace");
          await openSample(p);
          await p.locator('[data-sample="collectedAt"]').fill("");
          check((await downloadJSON(p)).sample.collectedAt === "", "explicitly clearing a restored partial date exports an empty collection time");
          await p.locator("#save").click();
          check(await p.evaluate(() => JSON.parse(localStorage.getItem("fieldlens.history"))[0].sample.collectedAt) === "", "explicitly clearing a restored partial date saves empty rather than restoring its former time");
        }
      }
      check(original.sample.collectedAt.length > 20, "initial fixture includes seconds and milliseconds");
    } finally { await context.close(); }
  }

  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  try {
    const p = await context.newPage();
    const original = await setup(p);
    await p.locator("#inspection-note").fill("仅改备注，不改时间");
    await p.locator("#save").click();
    check(await p.evaluate(() => JSON.parse(localStorage.getItem("fieldlens.history"))[0].sample.collectedAt) === original.sample.collectedAt, "editing other fields preserves original collection seconds and milliseconds");
    await partial(p);
    const writer = await context.newPage();
    writer.on("pageerror", (error) => errors.push(error.message));
    await writer.goto(base + "#history");
    await writer.locator("[data-details]").click();
    await writer.locator('[data-detail-tab="sample"]').click();
    await writer.locator("#detail-plot").fill("另一标签页地块");
    await writer.locator("#save-review").click();
    await p.locator("#workspace-conflict").waitFor({ state: "visible" });
    check(await p.locator('[data-sample="collectedAt"]').evaluate((el) => el.validity.badInput), "remote update retains an incomplete date-only draft");
    check(await p.locator("#workspace-plot").inputValue() === "原地块", "remote update does not substitute saved fields into the draft");
    check(await p.locator("#save").isDisabled(), "remote conflict cannot be overwritten by an incomplete draft");
    p.once("dialog", (dialog) => dialog.dismiss());
    await p.locator("#reload-workspace-record").click();
    check(await p.locator('[data-sample="collectedAt"]').evaluate((el) => el.validity.badInput), "cancelled reread retains the native draft");
    p.once("dialog", (dialog) => dialog.accept());
    await p.locator("#reload-workspace-record").click();
    check(await p.locator("#workspace-plot").inputValue() === "另一标签页地块" && await p.locator('[data-sample="collectedAt"]').evaluate((el) => !el.validity.badInput), "explicit reread discards the incomplete draft and loads saved fields");

    await partial(p);
    await navigate(p, "history");
    await p.locator("[data-details]").click();
    await p.locator('[data-detail-tab="sample"]').click();
    await p.locator("#detail-plot").fill("记录页更新的地块");
    await p.locator("#save-review").click();
    await navigate(p, "workspace");
    check(await p.locator('[data-sample="collectedAt"]').evaluate((el) => el.validity.badInput) && await p.locator("#workspace-plot").inputValue() === "另一标签页地块", "same-tab review saves preserve the separate incomplete workspace draft");
    await openSample(p);
    await p.locator('[data-sample="collectedAt"]').fill("2026-12-01T11:30");
    check((await downloadJSON(p)).sample.plot === "另一标签页地块", "sample auto-sync cannot silently replace an incomplete workspace draft");

    for (const action of ["new-image", "sample", "clear"]) {
      await partial(p);
      await p.locator("#workspace-plot").fill("应当重置的旧草稿");
      if (action === "new-image") await upload(p, true);
      else await p.locator(action === "sample" ? "#sample-top" : "#reset-image").click();
      check(await p.locator("#workspace-plot").inputValue() === "" && await p.locator('[data-sample="collectedAt"]').evaluate((el) => !el.validity.badInput), `${action}: explicitly starting a new sample resets the incomplete draft`);
    }
  } finally { await context.close(); }
  check(!errors.length, errors.join("; "));
  if (failures.length) throw Error(failures.join("\n"));
  return "PASS: incomplete native dates and sample drafts survive failed uploads, mode/route changes, detection and demo isolation; corrected drafts save/export, conflicts and explicit reread are safe, new samples reset, and untouched timestamp precision is retained";
}
