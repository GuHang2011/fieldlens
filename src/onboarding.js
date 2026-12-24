const steps = [
  {
    title: "先选择一张图片",
    text: "选择或拖入图片，也可以用摄像头拍照。在线体验请点「加载示例」，示例中的标注为预设数据。",
    target: "#upload",
    route: "workspace",
    action: "前往图像检测",
  },
  {
    title: "设置参数，查看检测区域",
    text: "选择检测方式和置信度阈值，再开始检测。检测自己的图片需连接本地 YOLO。点选结果可以定位对应区域。",
    target: "#mode",
    route: "workspace",
    action: "查看检测参数",
  },
  {
    title: "补充信息并保存",
    text: "检测完成后，填写样本编号、地块和采集时间，点「保存记录」。记录只保存数据和备注，请另行保留原图。",
    target: "#save",
    route: "workspace",
    action: "查看保存入口",
  },
  {
    title: "复核结果，安排后续观察",
    text: "打开「连续复核」或单条记录的「详情」，逐个核对区域，填写复查日期。切换标签会保留草稿，核对后记得保存。",
    target: "#start-review-queue",
    route: "history",
    action: "前往检测记录",
  },
  {
    title: "查看大屏与报告",
    text: "在大屏查看近 7 天或 30 天的巡检情况，点「专注展示」进行投屏。需要报告时，可在检测记录页筛选并打印为 PDF。",
    target: "#screen-focus",
    route: "dashboard",
    action: "前往数据大屏",
  },
  {
    title: "按需接入 AI 平台",
    text: "复核助手可直接答疑和整理本机记录。使用「平台 AI」需服务端配置密钥。选好记录后，请先核对预览再发送。",
    target: "#helper-tab-platform",
    route: "assistant",
    action: "打开复核助手",
  },
];

export function createOnboarding({ navigate }) {
  let index = 0,
    dialog,
    highlight,
    returnFocus,
    locating;
  const key = "fieldlens.guide.v1";
  function clearHighlight() {
    locating = false;
    window.removeEventListener("resize", positionGuide);
    document.removeEventListener("keydown", dismissGuide);
    highlight?.classList.remove("guide-highlight");
    highlight?.closest(".history-panel")?.classList.remove("guide-highlight");
    highlight = null;
  }
  function dismissGuide(event) {
    if (event.key === "Escape" && !event.defaultPrevented && !document.querySelector(":modal")) {
      event.preventDefault();
      close();
    }
  }
  function positionGuide() {
    if (!highlight?.isConnected) return;
    highlight.scrollIntoView({ block: "center", behavior: "instant" });
    dialog.classList.remove("guide-at-top");
    if (highlight.getBoundingClientRect().bottom + 8 > dialog.getBoundingClientRect().top)
      dialog.classList.add("guide-at-top");
  }
  function locate() {
    locating = false;
    const step = steps[index];
    highlight = document.querySelector(step.target);
    if (!highlight) return close();
    highlight.classList.add("guide-highlight");
    highlight.closest(".history-panel")?.classList.add("guide-highlight");
    // A modal dialog makes even the highlighted control inert.
    dialog.close();
    dialog.classList.add("guide-compact");
    dialog.querySelector("#guide-locate").textContent = "查看说明";
    dialog.show();
    if (!highlight.disabled) highlight.focus({ preventScroll: true });
    positionGuide();
    window.addEventListener("resize", positionGuide);
    document.addEventListener("keydown", dismissGuide);
  }
  function routeChanged() {
    if (locating && location.hash === "#" + steps[index].route) locate();
    else close();
  }
  function close() {
    clearHighlight();
    window.removeEventListener("hashchange", routeChanged);
    dialog?.close();
    dialog?.remove();
    dialog = null;
    const target = returnFocus?.isConnected
      ? returnFocus
      : document.querySelector("#onboarding-open");
    target?.focus();
  }
  function paint(focus) {
    clearHighlight();
    if (dialog.open && !dialog.matches(":modal")) dialog.close();
    dialog.classList.remove("guide-compact", "guide-at-top");
    const step = steps[index];
    dialog.innerHTML = `<div class="onboarding-head"><span>操作引导 · ${index + 1} / ${steps.length}</span><button class="text-button" id="guide-close" aria-label="关闭操作引导">关闭</button></div><div class="guide-progress" aria-hidden="true">${steps.map((_, i) => `<i class="${i <= index ? "active" : ""}"></i>`).join("")}</div><h2 id="onboarding-title">${step.title}</h2><p>${step.text}</p><button class="button outlined" id="guide-locate">${step.action} ↗</button><div class="onboarding-footer"><button class="button outlined" id="guide-previous" ${index === 0 ? "disabled" : ""}>上一步</button><button class="button primary" id="guide-next">${index === steps.length - 1 ? "完成引导" : "下一步"}</button></div>`;
    dialog.querySelector("#guide-close").onclick = close;
    dialog.querySelector("#guide-previous").onclick = () => {
      index--;
      paint(index ? "#guide-previous" : "#guide-locate");
    };
    dialog.querySelector("#guide-next").onclick = () => {
      if (index === steps.length - 1) {
        try {
          localStorage.setItem(key, "done");
        } catch {}
        window.dispatchEvent(new Event("fieldlens:guide-done"));
        close();
      } else {
        index++;
        paint("#guide-next");
      }
    };
    dialog.querySelector("#guide-locate").onclick = () => {
      if (highlight) return paint("#guide-locate");
      if (location.hash.slice(1).split("?")[0] === step.route) return locate();
      locating = navigate(step.route);
    };
    if (!dialog.open) dialog.showModal();
    if (focus) dialog.querySelector(focus).focus();
  }
  return {
    open() {
      if (dialog) return paint("#guide-locate");
      returnFocus = document.activeElement;
      index = 0;
      dialog = document.createElement("dialog");
      dialog.className = "onboarding-dialog";
      dialog.setAttribute("aria-labelledby", "onboarding-title");
      dialog.addEventListener("cancel", (e) => {
        e.preventDefault();
        close();
      });
      document.body.append(dialog);
      window.addEventListener("hashchange", routeChanged);
      paint();
    },
    close,
    completed() {
      try {
        return localStorage.getItem(key) === "done";
      } catch {
        return false;
      }
    },
  };
}
