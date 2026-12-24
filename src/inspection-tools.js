import { escapeHTML as esc, recordOptions } from "./record-fields.js";
import {
  REVIEW_LABELS,
  regionKeys,
  reviewCounts,
  comparisonWarnings,
} from "./review-domain.js";
import { taskLabel } from "./domain.js";

const when = (value) =>
  value ? new Date(value).toLocaleString("zh-CN") : "未填写";
const source = (r) =>
  r.mode === "demo" ? "预设演示（非模型推理）" : "模型推理";

export function regionDiagram(record) {
  const regions = record.detections.map(({ box }, i) => {
    const [left, top, right, bottom] = box.map(v => v * 100);
    // Anchor labels towards the map interior, even for tiny regions at an edge.
    const end = left > 50;
    return `<rect x="${left}%" y="${top}%" width="${right - left}%" height="${bottom - top}%"/><text x="${end ? right : left}%" y="${top}%" text-anchor="${end ? "end" : "start"}" dx="${end ? -3 : 3}" dy="${top > 75 ? -4 : 15}">${i + 1}</text>`;
  });
  return `<figure class="region-map"><svg role="img" aria-label="检测区域位置示意，非原图">${regions.join("")}</svg><figcaption>位置示意 · 非原图 · 共 ${regions.length} 个原始区域</figcaption></figure>`;
}

export function regionEditor(record) {
  const keys = regionKeys(record.detections);
  return `<section class="region-review"><h3>逐区域复核</h3><p class="field-help">原始类别、置信度和坐标保留。人工“保留”仅表示认可该检测区域，不代表确诊。</p><div class="region-layout">${regionDiagram(record)}<div class="table-scroll"><table><thead><tr><th>区域 / 类别</th><th>置信度 / 坐标</th><th>人工意见</th></tr></thead><tbody>${
    record.detections
      .map((d, i) => {
        const review = record.regionReviews?.find((r) => r.key === keys[i]);
        return `<tr><td data-label="区域 / 类别">#${i + 1} ${esc(d.label)}</td><td data-label="置信度 / 坐标">${(d.confidence * 100).toFixed(1)}%<small class="record-note">${d.box.map((v) => v.toFixed(3)).join(", ")}</small></td><td data-label="人工意见"><select data-region-status="${i}" aria-label="区域 ${i + 1} 复核状态">${Object.entries(
          REVIEW_LABELS,
        )
          .map(
            ([key, label]) =>
              `<option value="${key}" ${key === (review?.status || "pending") ? "selected" : ""}>${label}</option>`,
          )
          .join(
            "",
          )}</select><textarea data-region-note="${i}" aria-label="区域 ${i + 1} 复核说明" rows="2" maxlength="300" placeholder="复核说明（可选）">${esc(review?.note || "")}</textarea></td></tr>`;
      })
      .join("") ||
    '<tr><td colspan="3">该阈值下没有检测区域，可在下方填写整图复核备注或安排补拍。</td></tr>'
  }</tbody></table></div></div></section>`;
}

export function readRegionReviews(root, record) {
  return regionKeys(record.detections).flatMap((key, i) => {
    const status = root.querySelector(`[data-region-status="${i}"]`).value;
    const note = root.querySelector(`[data-region-note="${i}"]`).value.trim();
    return status === "pending" && !note ? [] : [{ key, status, note }];
  });
}

function summary(record, report = false) {
  const c = reviewCounts(record);
  const sample = record.sample;
  const task = record.followUp;
  return `<dl class="inspection-meta">${[
    ["记录 ID", record.id],
    ...(!report ? [["来源", source(record)], ["样本编号", sample?.code || "未填写"]] : []),
    ["人工查看", record.reviewed ? "已查看" : "待复核"],
    [sample?.timeSource === "entry" ? "录入时间" : "采集时间", when(sample?.collectedAt)],
    ["检测时间", when(record.date)],
    ["作物", sample?.crop || "未填写"],
    ["地块", sample?.plot || "未填写"],
    ["巡检批次", sample?.batch || "未填写"],
    ["阈值", `${Math.round(record.threshold * 100)}%`],
    ["模型", record.model || "未记录"],
    ["区域复核", `待确认 ${c.pending} · 保留 ${c.keep} · 疑似误检 ${c.reject}`],
    ["复查", [taskLabel(task), task?.dueDate].filter(Boolean).join(" ")],
    task?.reason && ["复查原因", task.reason],
    task?.linkedRecordId && ["关联记录 ID", task.linkedRecordId, true],
    task?.note && ["处理说明", task.note, true],
    record.notes && ["备注", record.notes, true],
  ]
    .filter(Boolean)
    .map(([label, value, wide]) => `<div${wide ? ' class="meta-wide"' : ""}><dt>${label}</dt><dd>${esc(value)}</dd></div>`)
    .join("")}</dl>`;
}

function makeDialog(title, className = "") {
  const dialog = document.createElement("dialog");
  dialog.className = `record-dialog inspection-dialog ${className}`;
  dialog.setAttribute("aria-label", title);
  dialog.innerHTML = `<div class="panel-heading"><h2>${title}</h2><button class="text-button" data-close>关闭</button></div><div class="dialog-body"></div>`;
  const opener = document.activeElement;
  dialog.querySelector("[data-close]").onclick = () => dialog.close();
  dialog.addEventListener(
    "close",
    () => {
      dialog.remove();
      if (opener?.isConnected) opener.focus();
    },
    { once: true },
  );
  document.body.append(dialog);
  return dialog;
}

export function openComparison(records) {
  if (records.length < 2) return;
  const dialog = makeDialog("两次记录对比");
  const body = dialog.querySelector(".dialog-body");
  body.innerHTML = `<p class="field-help">建议选择同一样本的两次记录。原图未保存，区域数量不能代表病情变化。</p>
    <div class="compare-selectors">
      <label>记录 1<select id="compare-a">${recordOptions(records, records[0].id)}</select></label>
      <label>记录 2<select id="compare-b"></select></label>
    </div>
    <label class="review-check compare-scope"><input type="checkbox" id="same-plot"/><span>记录 2 仅显示同一地块<span id="plot-hint"></span></span></label>
    <div id="compare-content" aria-live="polite"></div>`;
  const first = body.querySelector("#compare-a");
  const second = body.querySelector("#compare-b");
  const samePlot = body.querySelector("#same-plot");
  const out = body.querySelector("#compare-content");
  function updateOptions() {
    const a = records.find(r => r.id === first.value);
    const plot = a.sample?.plot;
    body.querySelector("#plot-hint").textContent = plot ? `（${plot}）` : "（记录 1 未填写地块）";
    const choices = samePlot.checked
      ? records.filter(r => plot && r.id !== a.id && r.sample?.plot === plot)
      : records;
    const previous = second.value;
    const selected = choices.find(r => r.id === previous) || choices.find(r => r.id !== a.id);
    second.disabled = !choices.length;
    second.innerHTML = recordOptions(choices, selected?.id);
    if (!choices.length) {
      out.textContent = plot
        ? "当前范围内没有同一地块的其他记录。请更换记录 1 或取消地块限制。"
        : "记录 1 未填写地块。请更换记录或取消地块限制。";
      return;
    }
    refresh();
  }
  function refresh() {
    const a = records.find(r => r.id === first.value);
    const b = records.find(r => r.id === second.value);
    if (a.id === b.id) {
      out.innerHTML = '<p class="error">请选择两条不同的记录。</p>';
      return;
    }
    const warnings = comparisonWarnings(a, b);
    const labels = [
      ...new Set([...a.detections, ...b.detections].map((d) => d.label)),
    ];
    out.innerHTML = `${warnings.length ? `<div class="demo-note"><ul>${warnings.map((w) => `<li>${esc(w)}</li>`).join("")}</ul></div>` : ""}<div class="compare-columns">${[a, b].map((r, i) => `<section><h3>记录 ${i + 1} · ${esc(r.name)}</h3>${regionDiagram(r)}${summary(r)}</section>`).join("")}</div><h3>原始区域数量</h3><div class="table-scroll"><table><thead><tr><th>类别</th><th>记录 1</th><th>记录 2</th></tr></thead><tbody>${labels.map((label) => `<tr><td>${esc(label)}</td><td>${a.detections.filter((d) => d.label === label).length}</td><td>${b.detections.filter((d) => d.label === label).length}</td></tr>`).join("") || '<tr><td colspan="3">两条记录均无检测区域，不能据此判断作物健康。</td></tr>'}</tbody></table></div>`;
  }
  first.onchange = samePlot.onchange = updateOptions;
  second.onchange = refresh;
  updateOptions();
  dialog.showModal();
  return dialog;
}

export function reportHTML(records) {
  const groups = [
    ["model", "模型检测记录"],
    ["demo", "预设演示记录（非模型推理）"],
  ];
  return `<p>本次选定 ${records.length} 条 · 已人工查看 ${records.filter((r) => r.reviewed).length} 条 · 待复查 ${records.filter((r) => r.followUp?.status === "pending").length} 条</p><p>报告保留原始检测及人工意见，不含原图。检测结果仅供筛查，不能作为病害确诊依据。</p>${groups
    .map(([mode, title]) => {
      const items = records.filter((r) => r.mode === mode);
      return items.length
        ? `<section class="report-group"><h2>${title} · ${items.length} 条</h2>${items
            .map((r) => {
              const keys = regionKeys(r.detections);
              return `<article class="report-record"><h3>${esc([r.sample?.code, r.name].filter(Boolean).join(" · "))}</h3>${summary(r, true)}<table><colgroup><col/><col/><col/><col/></colgroup><thead>
                <tr class="report-context"><th colspan="4">${source(r)} · 记录 ID ${esc(r.id)}</th></tr>
                <tr><th>区域 / 类别</th><th>置信度</th><th>坐标</th><th>人工意见 / 说明</th></tr>
              </thead><tbody>${
                r.detections
                  .map((d, i) => {
                    const review = r.regionReviews?.find(
                      (v) => v.key === keys[i],
                    );
                    return `<tr><td data-label="区域 / 类别">#${i + 1} ${esc(d.label)}</td><td data-label="置信度">${(d.confidence * 100).toFixed(1)}%</td><td data-label="坐标">${d.box.map((v) => v.toFixed(3)).join(", ")}</td><td class="report-region-review" data-label="人工意见 / 说明">${REVIEW_LABELS[review?.status || "pending"]}<br/>${esc(review?.note || "")}</td></tr>`;
                  })
                  .join("") ||
                '<tr><td colspan="4">该阈值下未检出区域，不能据此判断作物健康。</td></tr>'
              }</tbody></table></article>`;
            })
            .join("")}</section>`
        : "";
    })
    .join("")}`;
}

export function openReport(records, { selected = false } = {}) {
  if (!records.length) return;
  const dialog = makeDialog("巡检报告预览", "report-dialog");
  dialog.querySelector(".dialog-body").innerHTML =
    `<div class="report-controls"><label>学院 / 课程 / 单位（可选）<input id="report-institution" maxlength="100" placeholder="填写后显示在报告中"/></label><button class="button primary" id="print-report">打印 / 另存为 PDF</button><p class="field-help">${selected ? `报告仅使用已勾选的 ${records.length} 条记录。` : `报告使用当前筛选的全部 ${records.length} 条记录，包含其他分页。`}打印设置中可关闭浏览器页眉页脚。</p></div><div class="report-paper"><h1>禾镜 · 巡检报告</h1><p id="report-heading" hidden></p><p>生成时间：${esc(when(new Date().toISOString()))}</p>${reportHTML(records)}</div>`;
  dialog.querySelector("#report-institution").oninput = (e) => {
    const heading = dialog.querySelector("#report-heading");
    heading.textContent = e.target.value.trim();
    heading.hidden = !heading.textContent;
  };
  dialog.querySelector("#print-report").onclick = () => window.print();
  dialog.showModal();
  return dialog;
}
