async (page) => {
  const ok = (value, message) => { if (!value) throw Error(message); };
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.route("**/api/auth/session", route => route.fulfill({ json: { enabled: false, user: null } }));
  let hold = false;
  const pending = [];
  await page.route("**/api/health", route => {
    if (hold) pending.push(route);
    else return route.fulfill({ json: { ready: false } });
  });
  await page.goto("http://127.0.0.1:5176/#workspace");
  await page.locator(".connection").filter({ hasText: "尚未配置模型" }).waitFor();
  await page.locator("#file-input").setInputFiles({
    name: "connection-check.png", mimeType: "image/png",
    buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jH3sAAAAASUVORK5CYII=", "base64"),
  });
  await page.locator("#file-name").filter({ hasText: "connection-check.png" }).waitFor();
  hold = true;
  const request = async () => {
    const count = pending.length;
    await page.locator("#refresh-status").click();
    for (let i = 0; pending.length === count && i < 50; i++) await page.waitForTimeout(10);
    ok(pending.length === count + 1, "connection check starts one request");
    return pending.at(-1);
  };
  const finish = async (route, response) => {
    const received = page.waitForResponse(r => r.url().endsWith("/api/health"));
    await route.fulfill(response);
    await received;
    // Let response.json and its continuation complete before checking final state.
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  };
  for (const staleResponse of [{ json: { ready: false } }, { status: 503, json: { error: "暂不可用" } }]) {
    const older = await request(), newer = await request();
    await finish(newer, { json: { ready: true, model: "latest-model" } });
    await page.locator(".connection").filter({ hasText: "latest-model" }).waitFor();
    ok(await page.locator("#detect").isEnabled(), "latest success enables detection with a selected image");
    await finish(older, staleResponse);
    ok((await page.locator(".connection").innerText()).includes("latest-model"), "an older check cannot overwrite the newest ready result");
    ok(await page.locator(".setup-link").count() === 0, "stale failure cannot restore an obsolete setup link");
  }
  const older = await request(), newer = await request();
  await finish(newer, { status: 503, json: { error: "暂不可用" } });
  await page.locator(".connection").filter({ hasText: "未连接" }).waitFor();
  await finish(older, { json: { ready: true, model: "outdated-model" } });
  ok((await page.locator(".connection").innerText()).includes("未连接"), "older success cannot override the newest failure");
  ok(await page.locator("#detect").isDisabled(), "newest failure keeps detection unavailable");
  const retry = await request();
  await page.locator('[data-view="guide"]').click();
  await finish(retry, { json: { ready: true, model: "recovered-model" } });
  await page.locator('[data-view="workspace"]').click();
  ok((await page.locator(".connection").innerText()).includes("recovered-model"), "latest result survives navigation and successful retry");
  ok(await page.locator("#detect").isEnabled(), "successful retry restores detection for the same image");
  ok(!errors.length, errors.join("; "));
  return "PASS: latest connection check wins despite out-of-order success/failure; setup state, retry and navigation remain consistent";
}
