async (page) => {
  const failures = [];
  const check = (value, message) => { if (!value) failures.push(message); };
  page.on("pageerror", error => failures.push(error.message));
  await page.goto("http://127.0.0.1:4176/?demo=1#history");
  await page.locator("#ui-theme").selectOption("midnight");
  await page.evaluate(() => {
    const key = "fieldlens.demo.session.v1";
    const records = JSON.parse(sessionStorage.getItem(key));
    records[0].detections[0].box = [0.997, 0.994, 0.999, 0.9995];
    records[1].detections = Array.from({ length: 80 }, (_, i) => ({
      label: "叶片区域-" + i, confidence: 0.87, box: [0.001, 0.01, 0.999, 0.98],
    }));
    records[1].regionReviews = [];
    sessionStorage.setItem(key, JSON.stringify(records));
  });
  await page.reload();
  await page.locator("#compare-records").click();
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 800 });
    check(await page.locator(".compare-columns .region-map svg").first().evaluate(svg => {
      const text = svg.querySelector("text");
      const label = text.getBoundingClientRect(), map = svg.getBoundingClientRect();
      return parseFloat(getComputedStyle(text).fontSize) * text.getScreenCTM().d >= 14 &&
        label.left >= map.left && label.right <= map.right &&
        label.top >= map.top && label.bottom <= map.bottom;
    }), "edge region number fits at " + width);
  }
  await page.locator(".inspection-dialog [data-close]").click();
  await page.locator("#report-records").click();
  const report = page.locator(".report-paper");
  const first = report.locator("tbody tr").first();
  for (const width of [320, 390, 540, 541, 768, 1440]) {
    await page.setViewportSize({ width, height: 800 });
    check(await first.evaluate(row => {
      const range = document.createRange();
      range.selectNodeContents(row.cells[1]);
      return range.getClientRects().length === 1 &&
        row.cells[1].textContent === "94.6%" &&
        row.closest(".report-paper").scrollWidth <= row.closest(".report-paper").clientWidth + 1;
    }), "confidence uses one line and report fits at " + width);
    if (width <= 540) {
      check(await first.evaluate(row => row.cells[3].clientWidth >= row.clientWidth * 0.8 &&
        getComputedStyle(row.cells[3], "::before").content.includes("人工意见")),
      "review notes have a visible label and full row at " + width);
    }
  }
  const largeTable = report.locator(".report-record").nth(1).locator("table");
  check(await largeTable.locator("tbody tr").count() === 80, "long record includes all regions");
  await page.setViewportSize({ width: 320, height: 600 });
  await page.emulateMedia({ media: "print" });
  check(await largeTable.locator("thead").evaluate(head =>
    getComputedStyle(head).display === "table-header-group" &&
    head.innerText.includes("预设演示") && head.innerText.includes("demo-case-02")),
  "repeat source and record ID in the printed table header");
  const pdf = await page.pdf({ format: "A4", preferCSSPageSize: true });
  check(pdf.subarray(0, 5).toString() === "%PDF-", "printable A4 output");
  await page.emulateMedia({ media: "screen" });
  await page.locator(".report-dialog [data-close]").click();
  if (failures.length) throw Error(failures.join(" / "));
  return "PASS: edge labels fit diagrams, mobile confidence and notes are readable, long A4 tables repeat source and record ID";
}
