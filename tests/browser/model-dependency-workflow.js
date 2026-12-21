async (page) => {
  const ok = (value, message) => { if (!value) throw Error(message); };
  let health = {ready:false, code:"missing_yolo", model:"crop.pt"};
  await page.route("**/api/auth/session", route => route.fulfill({json:{enabled:false,user:null}}));
  await page.route("**/api/health", route => route.fulfill({json:health}));
  await page.goto("http://127.0.0.1:5176/#workspace");
  await page.locator(".connection").filter({hasText:"缺少 YOLO 依赖"}).waitFor();
  await page.locator("#file-input").setInputFiles("docs/mobile.png");
  const run = page.locator("#detect");
  await run.filter({hasText:"请先安装 YOLO 依赖"}).waitFor();
  ok(await run.isDisabled() && await page.locator(".setup-link").isVisible(), "missing dependency blocks detection and offers setup");
  health = {ready:true, model:"crop.pt"};
  await page.locator("#refresh-status").click();
  await page.locator(".connection.connected").filter({hasText:"crop.pt"}).waitFor();
  ok(await run.isEnabled(), "retry keeps the uploaded photo ready for detection");
  return "PASS: missing YOLO dependency, setup link, retained photo and recovery";
}
