async (page) => {
  const base = "http://127.0.0.1:4176/";
  const failures = [], errors = [];
  const check = (value, message) => { if (!value) failures.push(message); };
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(base + "#history");
  await page.evaluate(() => {
    const original = File.prototype.text;
    window.backupReads = {};
    File.prototype.text = async function () {
      const text = await original.call(this);
      if (!this.name.startsWith("delayed-")) return text;
      return new Promise((resolve, reject) => {
        window.backupReads[this.name] = {
          resolve: () => resolve(text),
          reject: () => reject(new Error("读取备份失败，请重试")),
        };
      });
    };
  });
  const upload = async (name, id = name, invalid = false) => {
    const record = {
      id, name: `${id}.png`, date: "2026-11-27T01:00:00.000Z",
      mode: "model", model: "backup-order-fixture", threshold: 0.5,
      detections: [{ label: "叶斑区域", confidence: 0.9, box: [0.1, 0.1, 0.6, 0.7] }],
    };
    const chooser = page.waitForEvent("filechooser");
    await page.locator("#backup-import").click();
    await (await chooser).setFiles({
      name, mimeType: "application/json",
      buffer: Buffer.from(invalid ? "{invalid" : JSON.stringify({ application: "禾镜 FieldLens", schemaVersion: 1, records: [record] })),
    });
    if (name.startsWith("delayed-")) await page.waitForFunction((key) => !!window.backupReads[key], name);
  };
  const settle = async (name, reject = false) => page.evaluate(async ({ name, reject }) => {
    window.backupReads[name][reject ? "reject" : "resolve"]();
    delete window.backupReads[name];
    // Let the application's awaited file-read handler complete before inspecting its UI effects.
    await new Promise((resolve) => setTimeout(resolve, 0));
  }, { name, reject });
  const closePreview = async () => {
    if (await page.locator("#backup-dialog").isVisible()) await page.locator("#backup-close").click();
  };

  await upload("delayed-first.json", "first-unwanted");
  await upload("second.json", "second-intended");
  await page.locator("#backup-dialog").waitFor({ state: "visible" });
  await page.locator("[data-import]").selectOption("skip");
  await settle("delayed-first.json");
  check((await page.locator("#backup-dialog").innerText()).includes("second-intended.png"), "late older file must not replace the latest preview");
  check(await page.locator("[data-import]").inputValue() === "skip", "late older file must retain the latest skip choice");
  check(await page.locator("#backup-confirm").isDisabled(), "late older file must not re-enable a skipped import");
  await closePreview();

  await upload("delayed-reopen.json");
  await upload("closed-latest.json");
  await page.locator("#backup-close").click();
  await settle("delayed-reopen.json");
  check(await page.locator("#backup-dialog").isHidden(), "late older file must not reopen a dismissed newer preview");
  await closePreview();

  await upload("delayed-stale-error.json");
  await upload("error-latest.json");
  await page.locator("#backup-dialog").waitFor({ state: "visible" });
  const beforeStaleError = await page.locator("#toast").textContent();
  await settle("delayed-stale-error.json", true);
  check(await page.locator("#toast").textContent() === beforeStaleError, "superseded read failures must not show a stale toast");
  check((await page.locator("#backup-dialog").innerText()).includes("error-latest.json.png"), "stale read failure preserves the current preview");
  await closePreview();

  await upload("delayed-before-invalid.json");
  await upload("invalid-latest.json", "invalid", true);
  await page.waitForFunction(() => document.querySelector("#toast").textContent.includes("文件不是有效的 JSON"));
  await settle("delayed-before-invalid.json");
  check(await page.locator("#backup-dialog").isHidden(), "latest invalid file still supersedes an older pending file");
  await closePreview();

  for (const reject of [false, true]) {
    const name = `delayed-departure-${reject}.json`;
    await upload(name);
    await page.locator('[data-view="workspace"]').click();
    await page.waitForURL((url) => url.hash === "#workspace");
    const previousToast = await page.locator("#toast").textContent();
    await settle(name, reject);
    check(await page.locator("dialog[open]").count() === 0, `leaving history prevents late ${reject ? "failure" : "success"} dialogs`);
    check(await page.locator("#toast").textContent() === previousToast, `leaving history suppresses late ${reject ? "failure" : "success"} feedback`);
    await page.locator('[data-view="history"]').click();
  }

  await upload("delayed-active-error.json");
  await settle("delayed-active-error.json", true);
  check((await page.locator("#toast").textContent()).includes("读取备份失败，请重试"), "the current file's read failure still gives useful feedback");
  await upload("retry.json", "retry-success");
  await page.locator("#backup-confirm").click();
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("fieldlens.history") || "[]"));
  check(saved.length === 1 && saved[0].id === "retry-success", "retry imports only the intended record after stale and failed reads");
  check(await page.locator("#backup-dialog").isHidden(), "successful retry closes its preview");

  const personal = await page.evaluate(() => localStorage.getItem("fieldlens.history"));
  for (const reject of [false, true]) {
    await page.locator('[data-view="demo"]').click();
    await page.locator('[data-demo-go="history"]').click();
    const name = `delayed-demo-exit-${reject}.json`;
    await upload(name);
    await page.locator("#demo-exit").click();
    check(await page.locator(".demo-session-banner").count() === 0, "exit returns to the personal workspace while a backup read is pending");
    const exitMessage = await page.locator("#toast").textContent();
    check(exitMessage.includes("已退出演示"), "demo exit gives its normal confirmation");
    await settle(name, reject);
    check(await page.locator("#toast").textContent() === exitMessage, `demo exit confirmation survives late ${reject ? "failed" : "successful"} backup reads`);
    check(await page.locator("dialog[open]").count() === 0, `late ${reject ? "failed" : "successful"} demo backup reads cannot open a personal-space dialog`);
    check(await page.evaluate(() => localStorage.getItem("fieldlens.history")) === personal, `late ${reject ? "failed" : "successful"} demo backup reads preserve personal records exactly`);
  }
  check(!errors.length, errors.join("; "));
  if (failures.length) throw Error(failures.join("\n"));
  return "PASS: latest backup selection and choices survive reversed reads; old success cannot reopen previews, stale failures and route/demo departures stay silent, personal records remain intact, current errors remain visible, and retry imports only the intended record";
}
