import specimenUrl from "/specimen.svg?inline";
import "./admin.css";
import "./features.css";
import "./practical.css";
import "./inspection.css";
import "./ui-refinement.css";
import "./access-screen.css";
import "./appearance.css";
import "./presentation.css";
import "./camera-skins.css";
import "./demo.css";
import "./helper.css";
import "./product-ui.css";
import "./home.css";
import "./themes.css";
import "./dashboard-themes.css";
import { renderHome } from "./home-view.js";
import { renderHelper } from "./helper-view.js";
import { createDemoSession } from "./demo-session.js";
import { renderDemoCenter } from "./demo-view.js";
import { createCamera } from "./camera.js";
import {
  initializeAppearance,
  themeControl,
  bindThemeControls,
} from "./appearance.js";
import { createAccess, apiFetch } from "./access.js";
import { renderDashboard } from "./dashboard.js";
import { createOnboarding } from "./onboarding.js";
import { newSample, sampleFields, readSample } from "./record-fields.js";
import { renderHistoryPage } from "./history-view.js";
import {
  downloadJSON,
  downloadCSV,
  downloadAnnotatedImage,
} from "./exports.js";
import {
  DEMO_DETECTIONS,
  visibleDetections,
  validateResult,
  loadHistory,
  normalizeSample,
  normalizeRecord,
  matchesTask,
  localDay,
  HISTORY_LIMIT,
} from "./domain.js";

const icons = {
  home: '<path d="M3.5 10 12 3l8.5 7v10H15v-6H9v6H3.5Z"/>',
  workspace: '<path d="M3 8V4h5m8 0h5v4M3 16v4h5m8 0h5v-4"/><path d="M8 15c0-6 3-7 8-7 0 5-1 8-8 7Zm0 0 4-4"/>',
  dashboard: '<rect x="2" y="4" width="20" height="14" rx="2"/><path d="M9 21h6m-3-3v3m-6-7v-2m4 2V8m4 6v-4m4 4V7"/>',
  assistant: '<path d="M6 4h12a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3h-8l-6 3v-4a3 3 0 0 1-1-2V7a3 3 0 0 1 3-3Z"/><path d="M7 9h10m-10 4h6"/>',
  demo: '<circle cx="12" cy="12" r="9"/><path d="M10 8v8l6-4Z"/>',
  guide: '<path d="M12 6Q8 3 2 5v14q6-2 10 1 4-3 10-1V5q-6-2-10 1v14"/>',
  scan: '<rect x="5" y="5" width="14" height="14" rx="3"/><path d="M2 8V2h6m8 0h6v6M2 16v6h6m8 0h6v-6M8 12h8"/>',
  leaf: '<path d="M5 19C-1 6 10 2 21 3c1 12-7 20-16 16Zm0 0L15 9"/>',
  history: '<path d="M3 11a9 9 0 1 1 2 7M3 4v7h7m2-5v6l4 2"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6m0-10v1"/>',
  upload: '<path d="M12 16V3m-5 5 5-5 5 5M4 15v6h16v-6"/>',
  arrow: '<path d="M4 12h16m-6-6 6 6-6 6"/>',
  download: '<path d="M12 3v13m-5-5 5 5 5-5M4 17v4h16v-4"/>',
  cross: '<path d="m6 6 12 12M6 18 18 6"/>',
  target:
    '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/><path d="M12 1v4m0 14v4M1 12h4m14 0h4"/>',
};
const icon = (name) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name] || icons.leaf}</svg>`;
const escape = (value) =>
  String(value).replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const apiEnabled =
  import.meta.env.DEV || import.meta.env.VITE_ENABLE_API === "true";
const access = createAccess(apiEnabled);
const demoSession = createDemoSession();
let demoActive =
  !apiEnabled && new URLSearchParams(location.search).get("demo") === "1";
let personalWorkspace, personalObjectUrl;
let demoScreenPreferences = { source: "demo", days: 7, distance: "standard" };
const recordStorage = () => (demoActive ? demoSession.storage : access.storage);
initializeAppearance();
let disposeView = () => {};
const onboarding = createOnboarding({
  navigate: (view) => {
    const editor = document.querySelector("#record-dialog");
    if (editor?.open && editor.dataset.dirty === "true") {
      if (!confirm("有未保存的修改，确定离开吗？")) return false;
      editor.close();
    }
    location.hash = view;
    return true;
  },
});
function initialHistory() {
  try {
    return loadHistory(recordStorage());
  } catch {
    return [];
  }
}
const state = {
  view: "workspace",
  mode: apiEnabled ? "model" : "demo",
  threshold: 0.5,
  boxes: true,
  detections: [],
  file: null,
  image: "",
  name: "",
  history: [],
  busy: false,
  status: "checking",
  model: "",
  resultModel: "",
  error: "",
  completed: false,
  previousResult: null,
  selected: -1,
  zoom: 1,
  loading: false,
  width: null,
  height: null,
  notes: "",
  sample: newSample(),
  sampleDraft: null,
  resultId: "",
  resultAt: "",
  elapsedMs: null,
  workspaceConflicts: [],
};
let objectUrl;
let selectionToken = 0;
let activeRequest;
let serviceCheckToken = 0;
const app = document.querySelector("#app");
const camera = createCamera({ onUsePhoto: (file) => acceptFile(file) });

function shell() {
  app.innerHTML = `<aside class="sidebar">
    <a class="brand" href="#home" aria-label="禾镜首页"><img src="./favicon.svg" alt=""/><span>禾镜 <b>FieldLens</b><small>作物视觉巡检</small></span></a>
    <button type="button" class="navigation-toggle" id="navigation-toggle" aria-expanded="false" aria-controls="primary-navigation">更多菜单 <span aria-hidden="true">☰</span></button><nav id="primary-navigation" aria-label="主导航">
      <button data-view="home">${icon("home")}<span>首页</span></button>
      <div class="nav-caption">巡检工作</div>
      <button data-view="workspace">${icon("workspace")}<span>图像检测</span></button>
      <button data-view="history">${icon("history")}<span>检测记录</span></button>
      <button data-view="dashboard">${icon("dashboard")}<span>数据大屏</span></button>
      <button data-view="assistant">${icon("assistant")}<span>复核助手</span></button>
      <div class="nav-caption">使用帮助</div>
      <button data-view="demo">${icon("demo")}<span>在线演示</span></button>
      <button data-view="guide">${icon("guide")}<span>运行指南</span></button>
      <button data-view="about">${icon("info")}<span>项目说明</span></button>
    </nav>
    <a class="source-link" href="https://github.com/GuHang2011/fieldlens" target="_blank" rel="noopener">GitHub 仓库 ${icon("arrow")}</a>
    <div class="sidebar-footer">FieldLens <span>v1.13.2</span></div>
  </aside>
  <div class="main-shell"><header class="topbar"><div class="breadcrumb" aria-label="当前位置"><span id="breadcrumb-group">检测管理</span><span aria-hidden="true">/</span><strong id="breadcrumb">图像检测</strong></div><div class="topbar-actions">${themeControl("ui-theme")}<button class="text-button" id="onboarding-open">操作引导</button>${demoActive ? '<span class="account-label demo-account-label">免登录演示</span>' : `<a class="account-label" href="#login">${escape(access.label())}</a>${access.user ? '<button class="text-button" id="logout">退出</button>' : '<a class="text-button" href="#login">登录</a>'}`} <span class="local-badge">${apiEnabled ? "本地运行" : "在线演示"}</span></div></header><main id="main"></main><footer class="page-footer">禾镜 FieldLens · 作物视觉巡检工作台</footer></div>
  <div id="toast" role="status" class="toast" hidden></div>`;
  if (demoActive) {
    app
      .querySelector(".topbar")
      .insertAdjacentHTML(
        "afterend",
        `<aside class="demo-session-banner" aria-label="当前演示空间"><details class="demo-banner-details" ${/刷新可能丢失|缓存无效/.test(demoSession.status()) ? "open" : ""}><summary>预置演示 · 非真实检测</summary><p id="demo-storage-status">${demoSession.status()}</p></details><a class="text-button" href="#demo">演示说明</a><button class="text-button" id="demo-exit">退出演示</button></aside>`,
      );
    document.querySelector("#demo-exit").onclick = () => exitDemo();
  }
  app.querySelectorAll("[data-view]").forEach(
    (button) =>
      (button.onclick = () => {
        if (location.hash === "#" + button.dataset.view) return;
        location.hash = button.dataset.view;
        // Keep the menu, counters and address in sync within this click.
        route();
      }),
  );
  const navigation = app.querySelector(".sidebar");
  const navigationToggle = app.querySelector("#navigation-toggle");
  const closeNavigation = () => {
    navigation.classList.remove("navigation-expanded");
    navigationToggle.setAttribute("aria-expanded", "false");
  };
  navigationToggle.onclick = () => {
    const expanded = navigationToggle.getAttribute("aria-expanded") !== "true";
    navigation.classList.toggle("navigation-expanded", expanded);
    navigationToggle.setAttribute("aria-expanded", String(expanded));
  };
  navigation.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && navigation.classList.contains("navigation-expanded")) {
      closeNavigation();
      navigationToggle.focus();
    }
  });
  navigation.querySelectorAll("[data-view]").forEach((button) => {
    button.addEventListener("click", () => { closeNavigation(); });
  });
  bindThemeControls(app);
  document.querySelector("#onboarding-open").onclick = () => onboarding.open();
  document.querySelector("#logout")?.addEventListener("click", async (event) => {
    const button = event.currentTarget;
    if (button.disabled) return;
    if (!confirm("退出当前账号？未保存的输入将丢失，已保存记录仍留在本机。"))
      return;
    button.disabled = true;
    button.textContent = "正在退出…";
    try {
      await access.logout();
    } catch (error) {
      toast(error.message);
    } finally {
      if (button.isConnected) {
        button.disabled = false;
        button.textContent = "退出";
      }
    }
  });
  render();
  access.renderSessionNotice(document.querySelector(".main-shell"));
}

function render() {
  disposeView();
  disposeView = () => {};
  if (
    access.enabled &&
    !access.user &&
    !["home", "login", "guide", "about", "demo"].includes(state.view)
  )
    state.view = "login";
  if (state.view !== "workspace") camera.close();
  document.body.classList.toggle("login-view", state.view === "login");
  document.body.classList.toggle("home-view", state.view === "home");
  document.body.classList.toggle("dashboard-view", state.view === "dashboard");
  app.querySelectorAll("[data-view]").forEach((button) => {
    button.classList.toggle("active", button.dataset.view === state.view);
    if (button.dataset.view === state.view)
      button.setAttribute("aria-current", "page");
    else button.removeAttribute("aria-current");
  });
  document.querySelector("#breadcrumb").textContent = {
    home: "首页",
    workspace: "图像检测",
    history: "检测记录",
    about: "项目说明",
    guide: "运行指南",
    dashboard: "数据大屏",
    login: "用户登录",
    demo: "在线演示",
    assistant: "复核助手",
  }[state.view];
  document.querySelector("#breadcrumb-group").textContent = [
    "workspace",
    "history",
    "dashboard",
    "assistant",
  ].includes(state.view)
    ? "检测管理"
    : "使用帮助";
  const main = document.querySelector("#main");
  if (state.view === "home") renderHome(main, { apiEnabled, enterDemo, icon });
  else if (state.view === "workspace") renderWorkspace(main);
  else if (state.view === "history") disposeView = renderHistory(main);
  else if (state.view === "assistant")
    disposeView = renderHelper(main, {
      getRecords: () => state.history,
      apiEnabled,
      scopeLabel: demoActive ? "演示空间" : "本机记录",
    });
  else if (state.view === "dashboard")
    disposeView = renderDashboard(main, {
      getRecords: () => state.history,
      toast,
      preferences: demoActive
        ? {
            read: () => demoScreenPreferences,
            save: (value) => {
              demoScreenPreferences = value;
            },
          }
        : undefined,
      scopeLabel: demoActive ? "当前演示空间" : "当前浏览器记录",
    });
  else if (state.view === "demo")
    renderDemoCenter(main, {
      active: demoActive,
      available: !apiEnabled,
      count: state.history.length,
      enter: enterDemo,
      reset: resetDemo,
      share: shareDemo,
    });
  else if (state.view === "login") disposeView = access.renderLogin(main);
  else if (state.view === "guide") renderGuide(main);
  else renderAbout(main);
}

function primaryAction() {
  if (state.loading) return { label: "图片读取中…", disabled: true };
  if (state.busy) return { label: "检测中…", disabled: true };
  if (state.mode === "demo")
    return {
      label: state.image ? "运行示例检测" : "加载示例并查看",
      disabled: false,
    };
  if (!apiEnabled) return { label: "本地运行后可检测", disabled: true };
  if (!state.file) return { label: "请先选择图片", disabled: true };
  if (state.status === "missingYolo")
    return { label: "请先安装 YOLO 依赖", disabled: true };
  if (state.status !== "ready")
    return { label: "请先连接模型服务", disabled: true };
  return { label: "开始检测", disabled: false };
}

function updateWorkspaceOverview() {
  const overview = document.querySelector(".workspace-overview");
  if (!overview) return;
  const today = localDay();
  for (const counter of overview.querySelectorAll("[data-count]")) {
    const filter = counter.dataset.count;
    const count = state.history.filter((record) =>
      filter === "review"
        ? !record.reviewed
        : matchesTask(record.followUp, filter, today),
    ).length;
    if (counter.textContent !== String(count)) counter.textContent = count;
  }
}

function renderWorkspace(main) {
  const action = primaryAction();
  main.innerHTML = `<section class="page-heading"><div><h1>图像检测</h1><p>采集图片，核对区域，再保存本次观察。</p></div><button class="button outlined" id="sample-top" ${state.busy ? "disabled" : ""}>加载示例</button></section>
  ${!apiEnabled && !demoActive ? `<div class="capability-banner"><div><strong>在线演示</strong><span>示例为预设标注；自己的图片需连接本地 YOLO 检测。</span></div><div class="page-actions"><a class="button outlined" href="#demo">完整交互演示</a><a class="text-button" href="#guide">本地运行指南</a></div></div>` : ""}
  ${!onboarding.completed() ? '<div class="guide-welcome"><span>初次使用，可跟着引导完成一次巡检。</span><button class="text-button" id="start-guide">开始引导 →</button></div>' : ""}
  <section class="workspace-overview" aria-label="巡检待办">
    <div class="workspace-overview-title"><strong>巡检待办</strong><span>${demoActive ? "当前演示空间" : "当前浏览器记录"}</span></div>
    <a href="#history?review=pending"><span>待复核</span><strong data-count="review"></strong><small>核对检测结果 ↗</small></a>
    <a href="#history?task=pending" aria-label="查看复查待办" aria-describedby="pending-count"><span>待复查</span><strong id="pending-count" data-count="pending"></strong><small>全部未完成安排 ↗</small></a>
    <a href="#history?task=today"><span>今日待办</span><strong data-count="today"></strong><small>今天需要复查 ↗</small></a>
    <a href="#history?task=overdue"><span>已逾期</span><strong data-count="overdue"></strong><small>优先处理 ↗</small></a>
  </section>
  <div class="workspace-grid"><section class="panel image-panel"><div class="panel-heading"><div><h2><span class="step-index">01</span> 检测图片</h2>${state.image ? `<span class="badge">${state.mode === "demo" ? "演示图片" : "已载入"}</span>` : ""}</div><label class="box-switch"><input type="checkbox" id="show-boxes" ${state.boxes ? "checked" : ""}/> 显示检测框</label></div>
  <div class="image-stage ${state.image ? "has-image" : "is-empty"}" id="dropzone">${state.image ? `<div class="image-wrap"><img id="specimen" src="${escape(state.image)}" alt="${escape(state.name)}"/><svg id="box-layer" aria-label="检测区域标注"></svg></div><div class="image-corner">${state.mode === "demo" ? "演示图片 · 预设标注" : "图片预览"}</div>` : `<button class="empty-upload" id="empty-upload" ${state.busy ? "disabled" : ""}>${icon("upload")}<strong>将图片拖到此处，或<span>点击上传</span></strong><span class="upload-hint">支持 JPG、PNG、WebP，单张不超过 10 MB</span></button>`}<div class="scan-line" ${state.busy ? "" : "hidden"}></div></div>
  <div id="region-navigation" role="group" aria-label="逐个查看检测区域" hidden>
    <button type="button" id="previous-region" class="text-button">上一处</button>
    <output id="region-position"></output>
    <button type="button" id="next-region" class="text-button">下一处</button>
    <button type="button" id="back-to-results" class="text-button">返回结果</button>
  </div>
  ${state.image ? `<div class="viewer-controls" aria-label="图片查看工具"><button class="button outlined" id="zoom-out" aria-label="缩小图片" ${state.zoom <= 0.5 ? "disabled" : ""}>−</button><output id="zoom-value">${Math.round(state.zoom * 100)}%</output><button class="button outlined" id="zoom-in" aria-label="放大图片" ${state.zoom >= 3 ? "disabled" : ""}>+</button><button class="text-button" id="zoom-fit">适应窗口</button><span>${state.width || "—"} × ${state.height || "—"} 像素</span><button class="text-button danger" id="reset-image" ${state.busy ? "disabled" : ""}>清除图片</button></div>` : ""}
  <div class="image-toolbar"><span id="file-name" title="${escape(state.name)}">${escape(state.name || "未选择图片")}</span><button class="button outlined" id="camera-open" ${state.busy || state.loading ? "disabled" : ""}>摄像头拍照</button><button class="button outlined" id="upload" ${state.busy ? "disabled" : ""}>${icon("upload")} ${state.image ? "更换图片" : "选择图片"}</button><input id="file-input" type="file" accept="image/jpeg,image/png,image/webp" hidden/></div>
  <details class="sample-details"><summary>样本信息 <span>编号、地块、批次与采集时间</span></summary>${sampleFields(state.sample, "workspace", state.history)}</details>
  <div class="demo-note">${icon("info")}<span>${state.mode === "demo" ? "示例标注为预设数据，不代表模型识别结果。" : apiEnabled ? "图片在点击检测后发送至本地服务。" : "在线版支持预览图片和查看示例；真实检测请在本地运行。"}</span></div></section>
  <aside class="inspector"><section class="panel settings"><div class="panel-heading"><h2><span class="step-index">02</span> 检测参数</h2></div><div class="settings-body"><label class="field-label" for="mode">检测方式</label><select id="mode" ${state.busy ? "disabled" : ""}><option value="demo" ${state.mode === "demo" ? "selected" : ""}>示例演示</option><option value="model" ${state.mode === "model" ? "selected" : ""}>YOLO 模型检测</option></select><div class="connection ${state.status === "ready" ? "connected" : ""}"><span class="status-dot"></span><span>${serviceLabel()}</span><button id="refresh-status" ${!apiEnabled || state.busy ? "hidden" : ""} aria-label="重新检查服务" title="重新检查服务">↻</button></div>
  <div class="range-heading"><label for="threshold">置信度阈值</label><output id="threshold-output">${Math.round(state.threshold * 100)}%</output></div><input id="threshold" type="range" min="10" max="99" value="${Math.round(state.threshold * 100)}" ${state.busy ? "disabled" : ""}/><div class="range-labels"><span>10%</span><span>99%</span></div><p class="field-help">低于阈值的结果不显示。模型检测调整参数后需重新运行。</p><button class="button primary" id="detect" ${action.disabled ? "disabled" : ""}>${icon("scan")} ${action.label}</button>${state.busy ? '<button class="text-button" id="cancel-detection">取消等待</button>' : state.mode === "model" && state.status !== "ready" ? '<a class="setup-link" href="#guide">查看环境配置与模型接入步骤</a>' : ""}<p class="error" id="error" role="alert" ${state.error ? "" : "hidden"}>${escape(state.error)}</p></div></section>
  <section class="panel results"><div class="panel-heading"><h2><span class="step-index">03</span> 检测结果</h2><span class="badge" id="result-count"></span></div><div id="results-summary" class="results-summary" hidden></div><div id="results-body"></div><div id="workspace-next" class="workspace-next" role="status" hidden></div><div class="record-draft"><label for="inspection-note">记录备注（可选）</label><textarea id="inspection-note" maxlength="1000" rows="2" placeholder="采集地点、样本编号或待复核事项">${escape(state.notes)}</textarea></div><div class="results-footer export-options"><button id="export-image" class="button outlined">导出标注图</button><button id="export-csv" class="button outlined">CSV</button><button id="export" class="button outlined">${icon("download")} 导出 JSON</button><button id="save" class="button primary">保存记录</button></div></section></aside></div>
  <p class="workspace-note">检测结果仅供参考，请结合实际情况复核。</p>`;
  // Native partial dates have an empty value; keep their editor to retain
  // unfinished segments across redraws and workspace navigation.
  if (state.sampleDraft)
    main.querySelector(".sample-details").replaceWith(state.sampleDraft);
  const welcome = main.querySelector(".guide-welcome");
  if (welcome) main.querySelector(".workspace-grid").insertAdjacentElement("afterend", welcome);
  main
    .querySelector("#start-guide")
    ?.addEventListener("click", () => onboarding.open());
  main.querySelectorAll("[data-sample]").forEach(
    (input) =>
      (input.oninput = () => {
        if (input.dataset.sample !== "collectedAt")
          state.sample = { ...state.sample, [input.dataset.sample]: input.value };
        try {
          state.sample = readSample(main, state.sample);
          state.sampleDraft = null;
        } catch (error) {
          if (main.querySelector('[data-sample="collectedAt"]').validity.badInput)
            state.sampleDraft = main.querySelector(".sample-details");
          toast(error.message);
        }
        renderResults();
      }),
  );
  document.querySelector("#sample-top").onclick = useSample;
  document.querySelector("#camera-open").onclick = (event) =>
    camera.open(event.currentTarget);
  document.querySelector("#upload").onclick = () =>
    document.querySelector("#file-input").click();
  document.querySelector("#file-input").onchange = (event) =>
    acceptFile(event.target.files[0]);
  const emptyUpload = document.querySelector("#empty-upload");
  if (emptyUpload)
    emptyUpload.onclick = () => document.querySelector("#file-input").click();
  const dropzone = document.querySelector("#dropzone");
  dropzone.ondragover = (event) => {
    event.preventDefault();
    dropzone.classList.add("dragging");
  };
  dropzone.ondragleave = () => dropzone.classList.remove("dragging");
  dropzone.ondrop = (event) => {
    event.preventDefault();
    dropzone.classList.remove("dragging");
    if (!state.busy) acceptFile(event.dataTransfer.files[0]);
  };
  document.querySelector("#show-boxes").onchange = (event) => {
    state.boxes = event.target.checked;
    renderResults();
    centerSelectedBox();
  };
  const threshold = document.querySelector("#threshold");
  threshold.style.setProperty(
    "--progress",
    `${((state.threshold * 100 - 10) / 89) * 100}%`,
  );
  threshold.oninput = (event) => {
    if (state.mode === "model") suspendResult();
    state.threshold = Number(event.target.value) / 100;
    threshold.style.setProperty(
      "--progress",
      `${((Number(event.target.value) - 10) / 89) * 100}%`,
    );
    document.querySelector("#threshold-output").textContent =
      `${event.target.value}%`;
    renderResults();
  };
  document.querySelector("#mode").onchange = (event) => {
    if (event.target.value === "demo") useSample();
    else {
      state.mode = "model";
      state.previousResult = null;
      state.detections = [];
      state.completed = false;
      state.error = "";
      render();
    }
  };
  document.querySelector("#refresh-status").onclick = checkService;
  document.querySelector("#detect").onclick = detect;
  document.querySelector("#export").onclick = () => {
    if (readWorkspaceSample()) downloadReport(currentRecord());
  };
  document.querySelector("#save").onclick = saveRecord;
  document.querySelector("#inspection-note").oninput = (event) => {
    state.notes = event.target.value;
    renderResults();
  };
  document.querySelector("#export-csv").onclick = () => {
    if (readWorkspaceSample()) downloadCSV([currentRecord()]);
  };
  document.querySelector("#export-image").onclick = async () => {
    if (!readWorkspaceSample()) return;
    const button = document.querySelector("#export-image");
    button.disabled = true;
    try {
      await downloadAnnotatedImage(state.image, currentRecord());
      toast("标注图片已导出");
    } catch (error) {
      toast(error.message || "图片导出失败，请重试");
    } finally {
      if (state.view === "workspace") renderResults();
    }
  };
  if (state.image) {
    const updateZoom = (value) => {
      state.zoom = Math.min(3, Math.max(0.5, value));
      fitImage();
      document.querySelector("#zoom-value").textContent =
        `${Math.round(state.zoom * 100)}%`;
      document.querySelector("#zoom-out").disabled = state.zoom <= 0.5;
      document.querySelector("#zoom-in").disabled = state.zoom >= 3;
    };
    document.querySelector("#zoom-in").onclick = () =>
      updateZoom(state.zoom + 0.25);
    document.querySelector("#zoom-out").onclick = () =>
      updateZoom(state.zoom - 0.25);
    document.querySelector("#zoom-fit").onclick = () => {
      updateZoom(1);
      dropzone.scrollTo(0, 0);
    };
    document.querySelector("#reset-image").onclick = clearImage;
  }
  const cancel = document.querySelector("#cancel-detection");
  if (cancel)
    cancel.onclick = () => {
      activeRequest?.abort();
    };

  const specimen = document.querySelector("#specimen");
  if (specimen) {
    specimen.onload = fitImage;
    if (specimen.complete) fitImage();
  }
  updateWorkspaceOverview();
  renderResults();
}

function fitImage() {
  const img = document.querySelector("#specimen");
  const stage = document.querySelector("#dropzone");
  if (!img || !stage || !img.naturalWidth) return;
  const scale =
    Math.min(
      stage.clientWidth / img.naturalWidth,
      stage.clientHeight / img.naturalHeight,
    ) * state.zoom;
  img.parentElement.style.width = `${img.naturalWidth * scale}px`;
  img.parentElement.style.height = `${img.naturalHeight * scale}px`;
  centerSelectedBox();
}

function centerSelectedBox() {
  if (state.zoom <= 1 || !state.boxes || state.selected < 0) return;
  const stage = document.querySelector("#dropzone");
  const rect = stage.querySelector(".detection-box.selected rect");
  if (!rect) return;
  // Pan only the preview. The results list and keyboard focus stay in place.
  const box = rect.getBoundingClientRect();
  const viewport = stage.getBoundingClientRect();
  stage.scrollBy({
    left: box.left + box.width / 2 - viewport.left - stage.clientLeft - stage.clientWidth / 2,
    top: box.top + box.height / 2 - viewport.top - stage.clientTop - stage.clientHeight / 2,
    behavior: "instant",
  });
}

function updateRegionNavigation(count) {
  const nav = document.querySelector("#region-navigation");
  nav.hidden = !state.boxes || state.selected < 0 || state.selected >= count;
  if (nav.hidden) return;
  nav.querySelector("output").textContent = `${state.selected + 1} / ${count}`;
  const previous = nav.querySelector("#previous-region");
  const next = nav.querySelector("#next-region");
  const focused = document.activeElement;
  previous.disabled = state.selected === 0;
  next.disabled = state.selected === count - 1;
  if (focused === next && next.disabled) previous.focus({ preventScroll: true });
  if (focused === previous && previous.disabled) next.focus({ preventScroll: true });
  previous.onclick = () => selectRegion(state.selected - 1);
  next.onclick = () => selectRegion(state.selected + 1);
  nav.querySelector("#back-to-results").onclick = () => {
    const row = document.querySelector(".result-row.selected");
    row.focus({ preventScroll: true });
    row.scrollIntoView({ block: "center", behavior: "instant" });
  };
}

function selectRegion(index, reveal = false) {
  const rows = document.querySelectorAll(".result-row");
  if (!rows[index]) return;
  state.selected = index;
  const boxes = document.querySelectorAll("#box-layer .detection-box");
  rows.forEach((row, i) => {
    row.classList.toggle("selected", i === index);
    row.setAttribute("aria-pressed", String(i === index));
    boxes[i]?.classList.toggle("selected", i === index);
  });
  updateRegionNavigation(rows.length);
  if (!state.boxes) return;
  centerSelectedBox();
  if (reveal) {
    const stage = document.querySelector("#dropzone");
    const bounds = stage.getBoundingClientRect();
    if (bounds.top < 0 || bounds.bottom > innerHeight)
      stage.scrollIntoView({ block: "center", behavior: "instant" });
  }
}

function serviceLabel() {
  if (!apiEnabled) return "在线演示，未连接模型服务";
  return {
    checking: "正在检查本地服务",
    offline: "本地服务未连接",
    missing: "服务在线 · 尚未配置模型",
    missingYolo: "服务在线 · 缺少 YOLO 依赖",
    ready: `YOLO 已就绪 · ${escape(state.model)}`,
  }[state.status];
}

function renderResults() {
  if (state.view !== "workspace") return;
  const focusedResult = document.activeElement?.dataset.result;
  const items = visibleDetections(state.detections, state.threshold);
  const listScroll = document.querySelector(".result-list")?.scrollTop || 0;
  if (state.selected >= items.length) state.selected = -1;
  document.querySelector("#result-count").textContent = state.completed
    ? `${items.length} 个区域`
    : "等待检测";
  const boxLayer = document.querySelector("#box-layer");
  if (boxLayer)
    boxLayer.innerHTML = !state.boxes
      ? ""
      : items
          .map((item, i) => {
            // Relative boxes track the photo, while type stays in screen pixels.
            const [x1, y1, x2, y2] = item.box.map((v) => v * 100);
            const right = x1 > 50;
            return `<g class="detection-box ${state.selected === i ? "selected" : ""}"><rect x="${x1}%" y="${y1}%" width="${x2 - x1}%" height="${y2 - y1}%"/><text x="${right ? x2 : x1}%" y="${y1}%" text-anchor="${right ? "end" : "start"}" dx="${right ? -3 : 3}" dy="${y1 < 20 ? 16 : -6}">${i + 1} / ${(item.confidence * 100).toFixed(1)}%</text></g>`;
          })
          .join("");
  document.querySelector("#results-body").innerHTML = items.length
    ? `<div class="result-table-heading"><span>序号</span><span>类别</span><span>置信度</span></div><div class="result-list">${items.map((item, i) => `<button class="result-row ${state.selected === i ? "selected" : ""}" data-result="${i}" aria-pressed="${state.selected === i}"><span class="result-number">${i + 1}</span><span class="result-label">${escape(item.label)}</span><strong>${(item.confidence * 100).toFixed(1)}%</strong></button>`).join("")}</div><p class="result-help">点击结果行可高亮对应区域。</p>`
    : `<div class="empty-results">${icon("scan")}<strong>${state.busy ? "正在检测" : state.completed ? "当前阈值下未检出区域" : "暂无检测结果"}</strong>${emptyResultAction()}</div>`;
  const restore = document.querySelector("#restore-result");
  if (restore) restore.onclick = () => {
    if (state.busy || state.loading || !state.previousResult) return;
    Object.assign(state, state.previousResult, { previousResult: null, completed: true, error: "" });
    render();
    document.querySelector("#threshold").focus({ preventScroll: true });
    toast("已恢复上次检测结果和阈值，未重新运行检测。");
  };
  const list = document.querySelector(".result-list");
  if (list) {
    list.scrollTop = listScroll;
    list.onclick = (event) => {
      const row = event.target.closest("[data-result]");
      if (row) selectRegion(Number(row.dataset.result), event.detail > 0);
    };
    if (!state.boxes)
      document.querySelector(".result-help").textContent = "勾选「显示检测框」后可查看对应区域。";
  }
  updateRegionNavigation(items.length);
  if (focusedResult !== undefined) {
    [...document.querySelectorAll("[data-result]")]
      .find((button) => button.dataset.result === focusedResult)
      ?.focus({ preventScroll: true });
  }
  document.querySelector("#export").disabled = !state.completed || state.busy;
  const saved = state.completed && state.resultId
    ? state.history.find((r) => r.id === currentRecord().id)
    : null;
  const conflicted = state.completed && (state.workspaceConflicts.includes(currentRecord().id) ||
    !!saved && !matchesWorkspaceResult(saved));
  document.querySelector("#save").disabled =
    !state.completed || state.busy || conflicted || !!(saved && sameWorkspaceFields(saved));
  document.querySelector("#save").textContent = saved
    ? sameWorkspaceFields(saved)
      ? "已保存"
      : "更新记录"
    : "保存记录";
  const next = document.querySelector("#workspace-next");
  next.hidden = !state.completed;
  const savedCurrent = saved && sameWorkspaceFields(saved);
  next.classList.toggle("is-saved", !!savedCurrent);
  next.innerHTML = savedCurrent
    ? '<strong>本次记录已保存</strong><span>前往记录页填写复核意见或安排复查。</span><a class="text-button" href="#history">查看检测记录 →</a>'
    : '<strong>下一步 · 核对并保存</strong><span>点击结果行核对区域，补充备注后保存记录。</span>';
  let conflict = document.querySelector("#workspace-conflict");
  if (!conflict) {
    next.insertAdjacentHTML("beforebegin", '<div class="record-conflict" id="workspace-conflict" role="alert" hidden><strong>当前记录已发生变化</strong><p></p><button class="button outlined" id="reload-workspace-record">重新读取已保存记录</button></div>');
    conflict = document.querySelector("#workspace-conflict");
  }
  conflict.hidden = !conflicted;
  if (conflicted) {
    next.hidden = true;
    const canReload = matchesWorkspaceResult(saved);
    conflict.querySelector("p").textContent = saved
      ? canReload
        ? "已保存记录有新修改。当前草稿仍在，可先导出 JSON；重新读取后再核对保存，避免覆盖新内容。"
        : "此记录的原始检测数据已变化，当前图片对应的是旧结果。请先导出当前草稿，重新检测后再保存。"
      : "此记录已删除。当前结果仍可导出；重新检测后可保存为新记录。";
    const reload = conflict.querySelector("button");
    reload.hidden = !canReload;
    reload.onclick = () => {
      if (!confirm("重新读取会替换当前工作台中的样本信息和备注，尚未保存的内容将丢失。继续吗？")) return;
      state.notes = saved.notes;
      state.sample = normalizeSample(saved.sample);
      state.sampleDraft = null;
      state.workspaceConflicts = state.workspaceConflicts.filter((id) => id !== saved.id);
      render();
    };
  }
  document.querySelector("#export-csv").disabled =
    !state.completed || state.busy;
  document.querySelector("#export-image").disabled =
    !state.completed || state.busy || !state.image;
  const summary = document.querySelector("#results-summary");
  summary.hidden = !state.completed;
  summary.textContent = state.completed
    ? `${new Set(items.map((item) => item.label)).size} 类 · ${items.length} 个区域${items.length ? ` · 最高置信度 ${(Math.max(...items.map((d) => d.confidence)) * 100).toFixed(1)}%` : ""}${state.mode === "model" && Number.isFinite(state.elapsedMs) ? ` · 推理 ${state.elapsedMs} ms` : ""}`
    : "";
}

function emptyResultAction() {
  if (state.busy) return "<p>请等待本次检测完成。</p>";
  if (state.completed) return "<p>未检出不代表健康，请结合实际复核。</p>";
  if (state.previousResult) {
    const threshold = Math.round(state.previousResult.threshold * 100);
    return `<p>可重新检测，或恢复同一张图片的上次结果。</p>
      <button class="button outlined" id="restore-result" ${state.loading ? "disabled" : ""}>恢复上次结果（阈值 ${threshold}%）</button>`;
  }
  return state.file ? "<p>确认参数后开始检测。</p>" : "<p>上传图片后开始检测，或加载示例。</p>";
}

// Keep the last successful result in memory until this photo is replaced or
// a new run succeeds. Notes, sample fields and conflict state remain live.
function suspendResult() {
  if (!state.completed) return;
  const { detections, threshold, selected } = state;
  state.previousResult = { detections, threshold, selected };
  state.completed = false;
  state.detections = [];
  state.selected = -1;
}

function useSample() {
  if (state.busy) return;
  loadSample();
  render();
}

function loadSample() {
  selectionToken++;
  if (objectUrl) {
    URL.revokeObjectURL(objectUrl);
    objectUrl = null;
  }
  Object.assign(state, {
    mode: "demo",
    file: null,
    image: specimenUrl,
    name: "示例图片.svg",
    zoom: 1,
    loading: false,
    width: 1000,
    height: 680,
    notes: "",
    sample: newSample(),
    sampleDraft: null,
    elapsedMs: null,
    resultId: crypto.randomUUID(),
    workspaceConflicts: [],
    resultAt: new Date().toISOString(),
    detections: [...DEMO_DETECTIONS],
    previousResult: null,
    completed: true,
    error: "",
    selected: -1,
  });
}

function clearImage(renderView = true) {
  if (state.busy) return;
  selectionToken++;
  if (objectUrl) {
    URL.revokeObjectURL(objectUrl);
    objectUrl = null;
  }
  Object.assign(state, {
    image: "",
    file: null,
    name: "",
    width: null,
    height: null,
    notes: "",
    sample: newSample(),
    sampleDraft: null,
    detections: [],
    previousResult: null,
    completed: false,
    loading: false,
    zoom: 1,
    resultId: "",
    workspaceConflicts: [],
    resultAt: "",
    error: "",
    elapsedMs: null,
  });
  if (renderView) render();
}

function demoLocation(active, view) {
  const url = new URL(location.href);
  if (active) url.searchParams.set("demo", "1");
  else url.searchParams.delete("demo");
  url.hash = view;
  history.replaceState(null, "", url);
  previousUrl = location.pathname + location.search + location.hash;
  state.view = view;
}

function enterDemo(view) {
  if (apiEnabled) return;
  if (state.busy || state.loading)
    return toast("请等待当前操作完成后进入演示。");
  camera.close();
  if (!demoActive) {
    personalWorkspace = { ...state };
    personalObjectUrl = objectUrl;
    objectUrl = null;
    demoActive = true;
    demoSession.initialize();
    clearImage(false);
    state.history = initialHistory();
    state.mode = "demo";
    state.threshold = 0.5;
    state.boxes = true;
  }
  demoLocation(true, view);
  if (view === "workspace" && !state.image) loadSample();
  shell();
}

function exitDemo(view = "workspace") {
  if (state.busy || state.loading)
    return toast("请等待当前操作完成后退出演示。");
  camera.close();
  clearImage(false);
  demoActive = false;
  if (personalWorkspace) Object.assign(state, personalWorkspace);
  objectUrl = personalObjectUrl || null;
  personalWorkspace = null;
  personalObjectUrl = null;
  state.history = initialHistory();
  demoLocation(false, view);
  shell();
  toast("已退出演示，回到本机工作区。");
}

function resetDemo() {
  if (
    !demoActive ||
    !confirm(
      "重置当前演示空间？演示修改将被 12 条初始案例替换，本机个人记录不受影响。",
    )
  )
    return;
  if (state.busy || state.loading) return toast("请等待当前操作完成后重置。");
  clearImage(false);
  demoSession.reset();
  demoScreenPreferences = { source: "demo", days: 7, distance: "standard" };
  state.history = initialHistory();
  shell();
  toast("已恢复 12 条演示案例。");
}

async function shareDemo() {
  const url = new URL("https://guhang2011.github.io/fieldlens/");
  url.searchParams.set("demo", "1");
  url.hash = "demo";
  try {
    await navigator.clipboard.writeText(url.href);
    toast("已复制演示链接，只分享入口，不包含你的修改或照片。");
  } catch {
    prompt("复制此链接即可打开在线演示，不包含你的修改或照片：", url.href);
  }
}

async function acceptFile(file) {
  if (!file || state.busy) return;
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type))
    return toast("请选择 JPG、PNG 或 WebP 图片");
  if (file.size > 10 * 1024 * 1024) return toast("图片不能超过 10 MB");
  const token = ++selectionToken;
  state.loading = true;
  render();
  const url = URL.createObjectURL(file);
  const probe = new Image();
  try {
    probe.src = url;
    await probe.decode();
    if (token !== selectionToken) {
      URL.revokeObjectURL(url);
      return;
    }
    if (probe.naturalWidth * probe.naturalHeight > 25000000)
      throw Error("图片分辨率过大，请缩小至 2500 万像素以内");
    if (objectUrl) URL.revokeObjectURL(objectUrl);
    objectUrl = url;
    Object.assign(state, {
      file,
      image: url,
      name: file.name,
      mode: "model",
      detections: [],
      previousResult: null,
      completed: false,
      error: "",
      selected: -1,
      zoom: 1,
      width: probe.naturalWidth,
      height: probe.naturalHeight,
      notes: "",
      sample: newSample(),
      sampleDraft: null,
      resultId: "",
      workspaceConflicts: [],
      resultAt: "",
      elapsedMs: null,
    });
  } catch (error) {
    URL.revokeObjectURL(url);
    if (token === selectionToken)
      toast(
        error.message.includes("分辨率")
          ? error.message
          : "图片无法读取，请选择有效的图像文件",
      );
  } finally {
    if (token === selectionToken) {
      state.loading = false;
      if (state.view === "workspace") render();
    }
  }
}

async function checkService() {
  if (state.busy) return;
  if (!apiEnabled) {
    state.status = "offline";
    return;
  }
  const token = ++serviceCheckToken;
  try {
    const response = await apiFetch("/api/health", {
      signal: AbortSignal.timeout(4000),
    });
    if (!response.ok) throw new Error();
    const data = await response.json();
    if (token !== serviceCheckToken) return;
    if (!data || typeof data.ready !== "boolean" ||
      (data.model != null && (typeof data.model !== "string" || data.model.length > 200)))
      throw new Error();
    state.status = data.ready ? "ready" : data.code === "missing_yolo" ? "missingYolo" : "missing";
    state.model = data.model?.trim() || "自定义模型";
  } catch {
    if (token !== serviceCheckToken) return;
    state.status = "offline";
  }
  if (state.view === "workspace") {
    // Service checks may finish while a native date field contains partial input.
    // Update connection controls without replacing the user's form.
    const connection = document.querySelector(".connection");
    connection.classList.toggle("connected", state.status === "ready");
    connection.querySelector("span:nth-child(2)").innerHTML = serviceLabel();
    const action = primaryAction();
    const detectButton = document.querySelector("#detect");
    detectButton.disabled = action.disabled;
    detectButton.innerHTML = `${icon("scan")} ${action.label}`;
    const setupLink = document.querySelector(".setup-link");
    if (state.mode === "model" && state.status !== "ready" && !state.busy) {
      if (!setupLink) detectButton.insertAdjacentHTML("afterend", '<a class="setup-link" href="#guide">查看环境配置与模型接入步骤</a>');
    } else setupLink?.remove();
  }
}

async function detect() {
  if (state.busy || state.loading) return;
  if (state.mode === "demo" && !state.image) {
    useSample();
    return;
  }
  if (state.mode === "model" && !apiEnabled) {
    state.error =
      "当前为静态展示版。请下载源码，在本地启动 YOLO 服务后检测自己的图片。";
    render();
    return;
  }
  if (state.mode === "model" && !state.file) {
    state.error = "请先选择一张本地图片，再运行 YOLO 检测。";
    render();
    return;
  }
  activeRequest = new AbortController();
  const requestedModel = state.model;
  state.busy = true;
  state.error = "";
  suspendResult();
  render();
  try {
    if (state.mode === "demo") {
      await new Promise((resolve, reject) => {
        const timer = setTimeout(resolve, 650);
        activeRequest.signal.addEventListener(
          "abort",
          () => {
            clearTimeout(timer);
            reject(new DOMException("已取消", "AbortError"));
          },
          { once: true },
        );
      });
      state.detections = [...DEMO_DETECTIONS];
    } else {
      const body = new FormData();
      body.append("image", state.file);
      body.append("confidence", String(state.threshold));
      const response = await apiFetch("/api/detect", {
        method: "POST",
        body,
        signal: AbortSignal.any([
          activeRequest.signal,
          AbortSignal.timeout(120000),
        ]),
      });
      let data;
      try {
        data = await response.json();
      } catch (error) {
        if (error.name !== "SyntaxError") throw error;
        throw new Error("检测服务返回了无效响应，请检查服务后重试。");
      }
      if (!response.ok)
        throw new Error(typeof data?.error === "string" && data.error.trim() ? data.error : "检测失败，请检查本地服务后重试。");
      if (data?.model != null && (typeof data.model !== "string" || !data.model.trim() || data.model.length > 200))
        throw new Error("检测服务返回了无效的模型信息，请检查服务后重试。");
      state.detections = validateResult(data);
      state.resultModel = data.model || requestedModel;
      state.elapsedMs =
        Number.isFinite(data.elapsed_ms) && data.elapsed_ms >= 0
          ? data.elapsed_ms
          : null;
    }
    state.completed = true;
    state.previousResult = null;
    state.resultId = crypto.randomUUID();
    state.workspaceConflicts = [];
    state.resultAt = new Date().toISOString();
    state.selected = -1;
    toast(
      state.mode === "demo"
        ? "示例已完成，标注为预设演示数据"
        : "检测完成，请复核结果",
    );
  } catch (error) {
    state.error =
      activeRequest?.signal.aborted || error.name === "AbortError"
        ? "已取消等待，可以重新开始。"
        : error.name === "TimeoutError"
          ? "检测超时，请检查模型和设备后重试。"
          : error.message === "Failed to fetch"
            ? "无法连接检测服务，请检查服务是否启动。"
            : error.message;
  } finally {
    state.busy = false;
    activeRequest = null;
    if (state.view === "workspace") render();
  }
}

function currentRecord() {
  const id = `${state.resultId}-${Math.round(state.threshold * 100)}`;
  const candidate = state.history.find((record) => record.id === id);
  const saved = matchesWorkspaceResult(candidate) ? candidate : null;
  return {
    id,
    name: state.name,
    date: state.resultAt,
    width: state.width,
    height: state.height,
    notes: state.notes.trim(),
    sample: normalizeSample(state.sample),
    followUp: saved?.followUp ?? null,
    regionReviews: saved?.regionReviews ?? [],
    reviewed: saved?.reviewed ?? false,
    model: state.mode === "model" ? state.resultModel : "",
    mode: state.mode,
    threshold: state.threshold,
    detections: visibleDetections(state.detections, state.threshold),
  };
}
function matchesWorkspaceResult(record) {
  return !!record && record.name === state.name && record.date === state.resultAt &&
    record.mode === state.mode && record.threshold === state.threshold &&
    record.width === state.width && record.height === state.height &&
    record.model === (state.mode === "model" ? state.resultModel : "") &&
    JSON.stringify(record.detections) === JSON.stringify(visibleDetections(state.detections, state.threshold));
}
function trackWorkspaceChanges(workspace, latest) {
  for (const previous of workspace.history) {
    if (workspace.resultId && previous.id.startsWith(`${workspace.resultId}-`) &&
        JSON.stringify(normalizeRecord(previous)) !== JSON.stringify(latest.find((record) => record.id === previous.id)) &&
        !workspace.workspaceConflicts.includes(previous.id)) workspace.workspaceConflicts.push(previous.id);
  }
}
function sameWorkspaceFields(record) {
  return (
    !state.sampleDraft &&
    record.notes === state.notes.trim() &&
    JSON.stringify(normalizeSample(record.sample)) ===
      JSON.stringify(normalizeSample(state.sample))
  );
}
// A detail edit and the workspace draft share the last saved record as a base.
// Only merge independent fields; leave the entire draft intact on a conflict.
function mergeWorkspaceEdits(previous, updated) {
  const notes = state.notes.trim();
  if (previous.notes !== updated.notes && notes !== previous.notes && notes !== updated.notes)
    return false;
  const before = normalizeSample(previous.sample);
  const after = normalizeSample(updated.sample);
  const draft = normalizeSample(state.sample);
  const merged = { ...draft };
  // A partial native date lives in the retained form, including its other fields.
  if (state.sampleDraft && JSON.stringify(before) !== JSON.stringify(after))
    return false;
  for (const key of ["code", "crop", "plot", "batch"]) {
    if (before[key] === after[key]) continue;
    if (draft[key] !== before[key] && draft[key] !== after[key]) return false;
    merged[key] = after[key];
  }
  const sameTime = (a, b) => a.collectedAt === b.collectedAt && a.timeSource === b.timeSource;
  if (!sameTime(before, after)) {
    if (!sameTime(draft, before) && !sameTime(draft, after)) return false;
    merged.collectedAt = after.collectedAt;
    merged.timeSource = after.timeSource;
  }
  if (notes === previous.notes) state.notes = updated.notes;
  if (!state.sampleDraft) state.sample = merged;
  return true;
}
function persistRecords(records) {
  if (records.length > HISTORY_LIMIT) {
    toast("最多保存 30 条，请先导出备份并整理旧记录。当前结果仍可导出。");
    return false;
  }
  try {
    recordStorage().setItem("fieldlens.history", JSON.stringify(records));
    const demoStatus = document.querySelector("#demo-storage-status");
    if (demoStatus) {
      demoStatus.textContent = demoSession.status();
      if (/刷新可能丢失|缓存无效/.test(demoSession.status()))
        demoStatus.closest("details").open = true;
    }
    const currentId = `${state.resultId}-${Math.round(state.threshold * 100)}`;
    const byId = new Map(records.map((record) => [record.id, record]));
    for (const previous of state.history) {
      const { id } = previous;
      if (!state.resultId || !id.startsWith(`${state.resultId}-`) || state.workspaceConflicts.includes(id))
        continue;
      const updated = byId.get(id);
      if (previous === updated) continue;
      if (!updated) state.workspaceConflicts.push(id);
      else if (id === currentId) {
        if (!matchesWorkspaceResult(updated) || !mergeWorkspaceEdits(previous, updated))
          state.workspaceConflicts.push(id);
      } else if (previous.notes !== updated.notes ||
          JSON.stringify(previous.sample) !== JSON.stringify(updated.sample)) {
        // Inactive thresholds must never replace the active draft.
        state.workspaceConflicts.push(id);
      }
    }
    state.history = records;
    return true;
  } catch {
    toast(access.sessionChanged
      ? "账号状态已变化，请先导出当前内容，再刷新确认账号。"
      : "浏览器存储不可用，请先导出报告保存结果");
    return false;
  }
}

function readWorkspaceSample() {
  try {
    state.sample = readSample(document.querySelector("#main"), state.sample);
    state.sampleDraft = null;
    return true;
  } catch (error) {
    const details = document.querySelector(".sample-details");
    details.open = true;
    details.querySelector(":invalid")?.focus();
    toast(error.message);
    return false;
  }
}
function saveRecord() {
  if (!state.completed || state.busy) return;
  if (!readWorkspaceSample()) return;
  const current = currentRecord();
  const previous = state.history.find((r) => r.id === current.id);
  if (state.workspaceConflicts.includes(current.id) || previous && !matchesWorkspaceResult(previous)) return;
  if (previous && sameWorkspaceFields(previous))
    return toast("这次检测已经保存");
  const record = previous
    ? { ...current, reviewed: previous.reviewed }
    : current;
  const next = [record, ...state.history.filter((r) => r.id !== record.id)];
  if (persistRecords(next)) {
    toast(previous ? "记录已更新" : "已保存到检测记录");
    updateWorkspaceOverview();
    renderResults();
  }
}
function downloadReport(record) {
  downloadJSON(record);
}
function renderHistory(main) {
  return renderHistoryPage(main, {
    getRecords: () => state.history,
    apiEnabled,
    storageNote: demoActive
      ? "演示空间 · 最多 30 条 · 修改仅保留在当前标签页。勾选后报告与 CSV 使用所选记录；备份始终包含全部记录，不含原图。"
      : undefined,
    persist: persistRecords,
    toast,
    initialReview: new URLSearchParams(location.hash.split("?")[1] || "").get("review") || "all",
    initialTask:
      new URLSearchParams(location.hash.split("?")[1] || "").get("task") ||
      "all",
  });
}

function renderGuide(main) {
  const windows = String.raw`python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r server/requirements-yolo.txt
$env:FIELDLENS_MODEL = 'D:\models\crop-detect.pt'
.\.venv\Scripts\python.exe -m server.app`;
  const unix = `python3 -m venv .venv\n.venv/bin/python -m pip install -r server/requirements-yolo.txt\nFIELDLENS_MODEL=/absolute/path/crop-detect.pt .venv/bin/python -m server.app`;
  main.innerHTML = `<section class="page-heading"><div><h1>运行指南</h1><p>在线体验与本地模型检测的使用方式。</p></div></section><section class="panel guide-panel"><div class="panel-heading"><h2>先选择使用方式</h2></div><div class="guide-body"><div class="guide-options"><div><h3>只体验操作</h3><p>加载示例后，可调节阈值、缩放图片、导出标注图，并在记录中填写复核备注。无需安装环境，示例结果为预设数据。</p><a class="button primary" href="#workspace">返回工作台</a></div><div><h3>识别自己的图片</h3><p>需要在电脑上运行前端和 Python 服务，并提供有授权的作物病害目标检测权重。在线静态页面不运行 YOLO。</p><a class="button outlined" href="https://github.com/GuHang2011/fieldlens" target="_blank" rel="noopener">下载项目源码</a></div></div><ol class="setup-steps"><li><h3>准备环境和模型</h3><p>Node.js 22.12+、Python 3.12。下载源码后进入项目目录，准备经授权的 YOLO 目标检测权重；普通 COCO 模型不能用于识别作物病害。</p></li><li><h3>启动模型服务</h3><p>将命令中的权重路径替换为实际路径。安装 YOLO 会下载 PyTorch 等依赖。</p><details open><summary>Windows PowerShell</summary><pre><code>${escape(windows)}</code></pre></details><details><summary>macOS / Linux</summary><pre><code>${escape(unix)}</code></pre></details></li><li><h3>另开终端启动前端</h3><pre><code>npm ci\nnpm run dev</code></pre><p>打开终端显示的地址。页面显示“YOLO 已就绪”后，上传图片并开始检测。</p></li></ol><div class="demo-note">${icon("info")}<span>提示未连接：检查 Python 服务是否在 5050 端口运行。提示缺少 YOLO 依赖：请在启动服务的 Python 环境中安装 server/requirements-yolo.txt 后重启。提示未配置模型：检查 FIELDLENS_MODEL 路径并重启服务。推理失败：检查权重是否为目标检测模型及服务日志。</span></div><a class="text-button" href="https://github.com/GuHang2011/fieldlens/blob/main/docs/DEPLOYMENT.md" target="_blank" rel="noopener">查看完整部署文档</a></div></section><section class="panel guide-panel"><div class="panel-heading"><h2>接入 AI 平台</h2><span class="badge">可选功能</span></div><div class="guide-body"><p>兼容 Chat Completions 接口的文字模型，包括 DeepSeek 等。YOLO 继续负责检测；AI 根据记录文字整理复核要点和巡检摘要。</p><ol><li>在 Python 服务端设置 FIELDLENS_AI_BASE_URL、FIELDLENS_AI_MODEL 和 FIELDLENS_AI_API_KEY，重启服务。</li><li>打开“复核助手 → 平台 AI”，选择记录并检查配置；详情中的 AI 辅助也可使用。</li><li>核对发送内容预览后提交问题，回答可另存为 TXT。</li></ol><p>密钥只放在服务端，不写入网页或备份。在线展示版不发送 AI 请求；未配置 AI 也能使用检测与记录功能。</p><a class="button outlined" href="https://github.com/GuHang2011/fieldlens/blob/main/docs/AI_PLATFORM.md" target="_blank" rel="noopener">查看 DeepSeek 与通用平台配置示例</a></div></section>`;
}

function renderAbout(main) {
  main.innerHTML = `<section class="page-heading"><div><h1>项目说明</h1><p>功能说明、运行方式与开源许可。</p></div></section>
  <section class="panel about-panel"><div class="panel-heading"><h2>禾镜 FieldLens</h2><span class="badge">v1.13.2</span></div><div class="about-body"><p>作物图像检测工具，支持图片缩放、YOLO 检测、逐区域人工复核、记录对比、巡检报告和可选的平台 AI 辅助。</p><dl class="description-list"><dt>界面</dt><dd>首页介绍巡检流程，工作台集中处理图片、结果与记录。支持浅色、青绿、深色、暖砂及跟随系统换肤；手机可拍照、查记录和处理复查待办。</dd><dt>在线演示</dt><dd>示例图片和标注均为预设数据。上传自己的图片可预览，真实识别需本地运行。</dd><dt>本地检测</dt><dd>启动 Python 服务并配置授权 YOLO 目标检测权重。支持的作物和病害类别取决于模型。</dd><dt>检测记录</dt><dd>最多保留 30 条，满额后停止新增；支持备份恢复、样本批次、复查待办、搜索筛选和单条删除；只存储在当前浏览器，不保存图片、不跨设备同步。</dd><dt>当前范围</dt><dd>支持单张图片或拍照检测、人工复核、记录对比和报告导出。可用巡检大屏展示进度，或通过复核助手查操作、整理记录。真实账号由管理员开通；暂不支持连续视频检测。</dd><dt>开源许可</dt><dd>AGPL-3.0-only。依赖和模型按各自许可使用；未打包参考项目授权不明的代码、数据和权重。</dd></dl><div class="about-links"><a class="button primary" href="https://github.com/GuHang2011/fieldlens" target="_blank" rel="noopener">查看源码</a><a class="button outlined" href="https://github.com/GuHang2011/fieldlens/blob/main/docs/DEPLOYMENT.md" target="_blank" rel="noopener">部署文档</a></div></div></section>`;
}

let toastTimer;
function toast(message) {
  const el = document.querySelector("#toast");
  el.textContent = message;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.hidden = true;
  }, 4500);
}
let previousUrl = location.pathname + location.search + location.hash;
function route() {
  const editor = document.querySelector("#record-dialog");
  const nextUrl = location.pathname + location.search + location.hash;
  if (
    editor?.open &&
    editor.dataset.dirty === "true" &&
    nextUrl === previousUrl
  )
    return;
  if (
    editor?.open &&
    editor.dataset.dirty === "true" &&
    !confirm("有未保存的修改，确定离开吗？")
  ) {
    history.replaceState(null, "", previousUrl);
    return;
  }
  const nextView = [
    "home",
    "workspace",
    "history",
    "about",
    "guide",
    "dashboard",
    "login",
    "demo",
    "assistant",
  ].includes(location.hash.slice(1).split("?")[0])
    ? location.hash.slice(1).split("?")[0]
    : !location.hash && !apiEnabled
      ? new URLSearchParams(location.search).get("demo") === "1"
        ? "demo"
        : "home"
      : "workspace";
  const requestedDemo =
    !apiEnabled && new URLSearchParams(location.search).get("demo") === "1";
  if (requestedDemo !== demoActive) {
    if (state.busy || state.loading) {
      history.replaceState(null, "", previousUrl);
      return toast("请等待当前操作完成后切换工作区。");
    }
    if (requestedDemo) enterDemo(nextView);
    else exitDemo(nextView);
    return;
  }
  previousUrl = nextUrl;
  const homeTransition = state.view === "home" || nextView === "home";
  state.view = nextView;
  if (document.querySelector("#main")) render();
  if (homeTransition) window.scrollTo(0, 0);
}
window.addEventListener("hashchange", () => {
  if (location.pathname + location.search + location.hash !== previousUrl) route();
});
window.addEventListener("popstate", () => {
  const requestedDemo =
    !apiEnabled && new URLSearchParams(location.search).get("demo") === "1";
  if (requestedDemo !== demoActive) route();
});
window.addEventListener("resize", fitImage);
window.addEventListener("beforeunload", (event) => {
  const editor = document.querySelector("#record-dialog");
  if (editor?.open && editor.dataset.dirty === "true") {
    event.preventDefault();
    event.returnValue = "";
  }
});
setInterval(updateWorkspaceOverview, 30000);
window.addEventListener("pageshow", updateWorkspaceOverview);
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) updateWorkspaceOverview();
});
window.addEventListener("fieldlens:login-required", () => {
  if (!access.user) return;
  access.expired = true;
  const label = document.querySelector(".account-label");
  if (label) label.textContent = "会话已过期，请重新登录";
});
window.addEventListener("fieldlens:guide-done", () =>
  document.querySelector(".guide-welcome")?.remove(),
);
window.addEventListener("storage", (event) => {
  if (event.key === "fieldlens.auth.changed") {
    if (apiEnabled) {
      access.invalidateSession();
      camera.close();
      activeRequest?.abort();
      access.renderSessionNotice(document.querySelector(".main-shell"));
    }
    return;
  }
  if (event.key === access.historyKey() || event.key === null) {
    const latest = loadHistory(access.storage);
    if (demoActive) {
      if (personalWorkspace) {
        trackWorkspaceChanges(personalWorkspace, latest);
        personalWorkspace.history = latest;
      }
      return;
    }
    // Keep a workspace draft from silently overwriting a newer saved record.
    trackWorkspaceChanges(state, latest);
    state.history = latest;
    window.dispatchEvent(new Event("fieldlens:records-changed"));
    updateWorkspaceOverview();
    if (state.view === "workspace") renderResults();
  }
});
async function boot() {
  app.innerHTML = '<p class="boot-status" role="status">正在打开禾镜…</p>';
  await access.initialize();
  if (demoActive) demoSession.initialize();
  state.history = initialHistory();
  route();
  if (demoActive && state.view === "workspace") loadSample();
  shell();
  checkService();
}
boot();
