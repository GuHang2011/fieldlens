const themeKey = "fieldlens.ui.theme.v1";
const screenKey = "fieldlens.screen.preferences.v1";
const themes = [
  ["classic", "经典浅色", "瓷白与松绿，日常巡检"],
  ["field", "田野青绿", "深绿导航，浅青底色"],
  ["lake", "湖畔蓝", "蓝灰导航，适合查看表格"],
  ["sand", "暖砂", "麦色纸面，适合阅读"],
  ["clay", "赤陶", "陶红与米白，暖调高对比"],
  ["orchid", "藤萝紫", "浅藤紫与墨紫，柔和明亮"],
  ["dark", "深色", "炭灰与松绿，夜间使用"],
  ["midnight", "深海夜色", "深蓝与冰蓝，适合暗室"],
  ["system", "跟随系统", "随设备切换经典浅色和深色"],
];
let selectedTheme = "classic";
let skinDialog, skinOpener;
let systemTheme;

function read(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function save(key, value) {
  try {
    localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}
function applyTheme(value) {
  selectedTheme = themes.some(([id]) => id === value) ? value : "classic";
  const theme =
    selectedTheme === "system"
      ? systemTheme?.matches
        ? "dark"
        : "classic"
      : selectedTheme;
  document.documentElement.dataset.uiTheme = theme;
  document.documentElement.dataset.tone =
    theme === "dark" || theme === "midnight" ? "dark" : "light";
  document.querySelectorAll("[data-ui-theme-select]").forEach((select) => {
    select.value = selectedTheme;
  });
  skinDialog?.querySelectorAll("[data-skin-choice]").forEach((input) => {
    input.checked = input.value === selectedTheme;
  });
  document.querySelectorAll("[data-skin-open]").forEach((button) => {
    const label = themes.find(([id]) => id === selectedTheme)[1];
    button.title = `界面换肤，当前为${label}`;
  });
}

function revealSkinChoice(focus = false) {
  if (!skinDialog?.open) return;
  const current = skinDialog.querySelector("input:checked");
  if (focus || document.activeElement?.matches("[data-skin-choice]"))
    current.focus({ preventScroll: true });
  const card = current.closest(".skin-card");
  const body = skinDialog.querySelector(".skin-body");
  // Keep the radio reachable even when zoom leaves less than one card of space.
  const target = card.offsetHeight > body.clientHeight ? current : card;
  target.scrollIntoView({ block: "nearest", behavior: "instant" });
}

function chooseTheme(value) {
  applyTheme(value);
  const saved = save(themeKey, selectedTheme);
  const status = skinDialog?.querySelector("#skin-status");
  if (status)
    status.textContent = saved
      ? "已应用，当前浏览器会记住此选择。"
      : "已应用。浏览器未允许保存设置，刷新后可能恢复默认。";
  revealSkinChoice(true);
}

function closeSkinPanel() {
  if (!skinDialog) return;
  skinDialog?.close();
  skinDialog?.remove();
  skinDialog = null;
  if (skinOpener?.isConnected) skinOpener.focus({ preventScroll: true });
}

function openSkinPanel(opener) {
  if (skinDialog?.open) return;
  skinOpener = opener;
  skinDialog = document.createElement("dialog");
  skinDialog.className = "record-dialog skin-dialog";
  skinDialog.setAttribute("aria-labelledby", "skin-title");
  const preview = (palette) => `<span class="skin-preview" data-palette="${palette}" aria-hidden="true">
    <i class="mini-nav"><i></i><i></i><i></i></i>
    <span class="mini-main"><i class="mini-head"></i><i class="mini-chart"><i></i><i></i><i></i><i></i><i></i><i></i></i><i class="mini-list"></i></span>
  </span>`;
  skinDialog.innerHTML = `<div class="panel-heading"><h2 id="skin-title">界面换肤</h2><button class="text-button" id="skin-close">关闭</button></div>
    <div class="skin-body"><fieldset class="skin-options"><legend>选择主题</legend>
      ${themes.map(([value, label, description]) => `<label class="skin-card">
        <input type="radio" name="fieldlens-skin" value="${value}" data-skin-choice/>
        <span class="skin-sample">${value === "system" ? preview("classic") + preview("dark") : preview(value)}</span>
        <strong>${label}</strong><small>${description}</small>
      </label>`).join("")}
    </fieldset></div>
    <div class="skin-footer"><button class="text-button" id="skin-reset">恢复默认</button><p id="skin-status" role="status">选择后立即应用，保留当前图片和输入。</p><button class="button primary" id="skin-done">完成</button></div>`;
  (document.fullscreenElement || document.body).append(skinDialog);
  applyTheme(selectedTheme);
  skinDialog
    .querySelectorAll("[data-skin-choice]")
    .forEach((input) => (input.onchange = () => chooseTheme(input.value)));
  skinDialog.querySelector("#skin-close").onclick = closeSkinPanel;
  skinDialog.querySelector("#skin-done").onclick = closeSkinPanel;
  skinDialog.querySelector("#skin-reset").onclick = () =>
    chooseTheme("classic");
  skinDialog.addEventListener("cancel", (event) => {
    event.preventDefault();
    closeSkinPanel();
  });
  skinDialog.showModal();
  revealSkinChoice(true);
  const observer = new ResizeObserver(() => revealSkinChoice());
  observer.observe(skinDialog.querySelector(".skin-body"));
  skinDialog.addEventListener("close", () => observer.disconnect(), { once: true });
}

export function initializeAppearance() {
  systemTheme = window.matchMedia("(prefers-color-scheme: dark)");
  applyTheme(read(themeKey));
  systemTheme.addEventListener("change", () => {
    if (selectedTheme === "system") applyTheme("system");
  });
  window.addEventListener("hashchange", closeSkinPanel);
  window.addEventListener("storage", (event) => {
    if (event.key === themeKey || event.key === null) {
      applyTheme(read(themeKey));
      revealSkinChoice();
    }
  });
}

export function skinButton() {
  const label = themes.find(([id]) => id === selectedTheme)[1];
  return `<button class="text-button" type="button" data-skin-open aria-haspopup="dialog" title="界面换肤，当前为${label}">
    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M12 3a9 9 0 1 0 0 18h1.2a2 2 0 0 0 1.6-3.2l-.3-.4a2 2 0 0 1 1.6-3.2h1.7C23 14.2 21.7 3 12 3Z"/><g fill="currentColor" stroke="none"><circle cx="7" cy="13" r="1.45"/><circle cx="8.4" cy="8.6" r="1.45"/><circle cx="12.8" cy="7.3" r="1.45"/><circle cx="16.8" cy="10" r="1.45"/></g></svg>换肤</button>`;
}

export function themeControl(id) {
  return `<div class="theme-switcher"><label class="theme-control" for="${id}"><span>界面</span><select id="${id}" data-ui-theme-select>${themes.map(([value, label]) => `<option value="${value}">${label}</option>`).join("")}</select></label>${skinButton()}</div>`;
}

export function bindThemeControls(root) {
  root.querySelectorAll("[data-ui-theme-select]").forEach((select) => {
    select.value = selectedTheme;
    select.onchange = () => {
      chooseTheme(select.value);
    };
  });
  root
    .querySelectorAll("[data-skin-open]")
    .forEach((button) => (button.onclick = () => openSkinPanel(button)));
}

export function readScreenPreferences() {
  let value;
  try {
    value = JSON.parse(read(screenKey));
  } catch {
    /* Use defaults. */
  }
  return {
    source: ["all", "model", "demo"].includes(value?.source)
      ? value.source
      : "all",
    days: [7, 30].includes(value?.days) ? value.days : 7,
    distance: ["standard", "far", "hall"].includes(value?.distance)
      ? value.distance
      : "standard",
  };
}

export function saveScreenPreferences(value) {
  save(screenKey, JSON.stringify(value));
}
