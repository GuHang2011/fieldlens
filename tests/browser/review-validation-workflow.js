async (page) => {
  const base = "http://127.0.0.1:4176/";
  const errors = [];
  for (const [width, height] of [[320, 568], [568, 320], [390, 640], [1440, 900]]) {
    const context = await page.context().browser().newContext({ viewport: { width, height } });
    const p = await context.newPage();
    p.on("pageerror", (error) => errors.push(error.message));
    const check = (value, message) => {
      if (!value) throw Error(`${width}×${height}: ${message}`);
    };
    const tab = (key) => p.locator(`[data-detail-tab="${key}"]`).click();
    const error = p.locator("#detail-error");
    const expectField = async (field, message) => {
      check((await error.innerText()).includes(message), "invalid field has a specific message");
      check(await field.evaluate((input) => {
        const visible = (el) => {
          const { x, y, width, height } = el.getBoundingClientRect();
          return document.elementFromPoint(x + width / 2, y + height / 2) === el;
        };
        return input === document.activeElement && input.getAttribute("aria-invalid") === "true" &&
          input.getAttribute("aria-describedby") === "detail-error" &&
          visible(input) && visible(document.getElementById("detail-error")) &&
          parseFloat(getComputedStyle(document.getElementById("detail-error")).fontSize) >= 14;
      }), `${message} and its focused field must both be in view`);
    };
    const expectClear = async () => {
      check(await error.isHidden(), "correction dismisses the field error");
      check(await p.locator('#record-dialog [aria-invalid="true"], #record-dialog [aria-describedby="detail-error"]').count() === 0, "obsolete field associations are removed");
    };
    const partialDate = async (input, value) => {
      await input.fill(value);
      await input.focus();
      await input.press("ArrowLeft");
      await input.press("Backspace");
      check(await input.evaluate((el) => el.validity.badInput), "native date is incomplete");
    };
    try {
      await p.goto(base + "?demo=1#history");
      await p.locator("#start-review-queue").click();
      const progress = p.locator("#review-queue-progress");
      const first = await progress.textContent();
      await p.locator("#record-notes").fill("核查叶背");
      await tab("sample");
      const collected = p.locator('[data-sample="collectedAt"]');
      await partialDate(collected, "2026-11-16T09:30");
      await tab("review");
      await p.locator("#save-next-review").click();
      await expectField(collected, "采集时间");
      await collected.fill("2026-11-16T10:00");
      await expectClear();
      await tab("followup");
      const reason = p.locator("#followup-reason");
      const due = p.locator("#followup-date");
      await reason.fill(" ");
      await tab("review");
      await p.locator("#save-next-review").click();
      await expectField(reason, "复查原因");
      await p.locator("#followup-note").fill("明天补拍");
      check(await error.isVisible(), "unrelated edits keep the error");
      await reason.fill("需要补拍");
      await expectClear();
      await partialDate(due, "2026-11-16");
      await tab("sample");
      await p.locator("#detail-export").click();
      await expectField(due, "复查日期");
      await p.locator("[data-due-offset='1']").click();
      await expectClear();
      const download = p.waitForEvent("download");
      await p.locator("#detail-export").click();
      const stream = await (await download).createReadStream();
      let text = "";
      for await (const chunk of stream) text += chunk.toString();
      const draft = JSON.parse(text);
      check(draft.notes === "核查叶背" && draft.followUp.reason === "需要补拍" &&
        draft.followUp.dueDate === await due.inputValue(), "corrected draft is exported");
      await expectClear();
      check(await progress.textContent() === first, "validation and export keep queue position");
      await p.locator("#save-next-review").click();
      check((await progress.textContent()).includes("2 /"), "corrected save advances the queue");

      await p.locator("#close-detail").click();
      await p.locator("[data-task='all']").click();
      await p.locator("#records-table tr:not(:has([data-followup])) [data-details]").first().click();
      await tab("followup");
      await p.locator("#followup-enabled").check();
      await p.locator("#save-review").click();
      await expectField(reason, "复查原因");
      await p.locator("#followup-enabled").uncheck();
      await expectClear();
      await p.locator("#save-review").click();
      check(await p.locator("#record-dialog").isHidden(), "cancelling a new follow-up permits saving");
    } finally { await context.close(); }
  }
  if (errors.length) throw Error(errors.join("\n"));
  return "PASS: review validation focuses a visible field with inline feedback, preserves queue position and draft, clears errors on correction or cancellation, and allows JSON export and save at four sizes";
}
