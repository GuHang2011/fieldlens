import { bindThemeControls, skinButton, themeControl } from "./appearance.js";

export function renderHome(main, { apiEnabled, enterDemo, icon }) {
  const open = (view, label, className = "home-link") =>
    `<a class="${className}" href="#${view}" ${!apiEnabled ? `data-home-demo="${view}"` : ""}>${label}</a>`;
  main.innerHTML = `<div class="home-page">
    <a class="home-skip" href="#home" id="home-skip">跳到首页内容</a>
    <header class="home-header"><div class="home-nav">
      <a class="home-brand" href="#home" aria-label="禾镜首页"><img src="./favicon.svg" alt="" width="26" height="26"/><strong>禾镜</strong><span>FieldLens</span></a>
      <nav aria-label="首页导航"><button id="home-explore" type="button">巡检流程</button><a href="#history">检测记录</a><a href="#about">项目说明</a></nav>
      <div class="home-nav-tools">${skinButton()}<a class="home-nav-action" href="#workspace">进入工作台<span aria-hidden="true"> ↗</span></a></div>
    </div></header>
    <section class="home-hero" aria-labelledby="home-title" id="home-content" tabindex="-1">
      <div class="home-hero-copy">
        <p class="home-eyebrow">禾镜 · 作物图像检测与复核</p>
        <h1 id="home-title">田间巡检工作台</h1>
        <p class="home-intro">拍下叶片，记录地块和采集时间。<br>下次巡检时，对照同一地块的两次记录。</p>
        <div class="home-actions">${open("workspace", (apiEnabled ? "开始一次巡检" : "打开在线演示") + ' <span aria-hidden="true">→</span>', "home-button")}<button class="home-link" type="button" id="home-flow">巡检流程 <span aria-hidden="true">↓</span></button></div>
        <p class="home-caption">${apiEnabled ? "实际识别需要配置作物模型，结果由现场人员复核。" : "免登录 · 12 条预置案例，3 个示意地块"}</p>
      </div>
      <figure class="home-hero-figure">
        <picture class="home-hero-media"><source media="(max-width: 650px)" srcset="./home-field-mobile.webp"/><img src="./home-field.webp" width="1920" height="1080" alt="夕阳下的农田与整齐的作物行列" fetchpriority="high"/></picture>
        <figcaption class="home-photo-caption"><span>田间摄影</span><a href="https://unsplash.com/photos/sYffw0LNr7s" target="_blank" rel="noopener">Unsplash ↗</a></figcaption>
      </figure>
    </section>
    <nav class="home-module-nav" aria-label="工作入口">${[
      ["workspace", "图像检测", "查看叶片标注"],
      ["history", "记录复核", "按地块查找样本"],
      ["dashboard", "巡检大屏", "查看近一周进展"],
      ["assistant", "复核助手", "整理复核清单"],
    ]
      .map(([view, title, text]) =>
        open(
          view,
          `<span class="home-module-index" aria-hidden="true">${icon(view)}</span><span class="home-module-copy"><strong>${title}<span aria-hidden="true">↗</span></strong><span>${text}</span></span>`,
          "home-module home-module--" + view,
        ),
      )
      .join("")}</nav>
    <section class="home-workspace home-section" id="home-features" tabindex="-1" aria-labelledby="home-workspace-title">
      <div class="home-section-heading"><div><p class="home-eyebrow">工作流程</p><h2 id="home-workspace-title">如何记录一次巡检</h2></div><div><p>先核对图片上的标注，填写地块、批次和观察备注。保存后，在检测记录中逐个区域填写复核意见。</p>${open("workspace", '打开图像检测 <span aria-hidden="true">›</span>')}</div></div>
      <figure class="home-product"><img src="./home-workspace.webp?v=1.13.0" width="1600" height="1000" loading="lazy" alt="禾镜检测工作台，包含叶片图片、检测标注、样本信息和检测结果"/><figcaption><span>工作台界面</span><span>预置图片与标注用于演示</span></figcaption></figure>
      <ol class="home-workflow"><li><span>01</span><strong>采集</strong><p>上传图片或拍照，填写地块与批次。</p></li><li><span>02</span><strong>识别与复核</strong><p>查看检测框，逐个区域记录判断。</p></li><li><span>03</span><strong>保存与跟进</strong><p>保存记录，按需安排复查或导出。</p></li></ol>
    </section>
    <div class="home-feature-pair">
      <section class="home-feature home-records"><div class="home-feature-copy"><p class="home-eyebrow">检测记录</p><h2>哪些样本需要复查？</h2><p>按地块或复查原因搜索，点击计划日期就能调整安排。勾选记录后可导出巡检报告。</p>${open("history", '查看检测记录 <span aria-hidden="true">›</span>')}</div><img src="./home-records.webp?v=1.13.0" width="1600" height="1000" loading="lazy" alt="检测记录界面，显示待办统计、筛选条件和巡检记录列表"/></section>
      <section class="home-feature home-screen"><div class="home-feature-copy"><p class="home-eyebrow">巡检大屏</p><h2>本周巡检进度</h2><p>按时间范围汇总记录、区域和待办。投屏时可调大字号或收起设置。</p>${open("dashboard", '打开数据大屏 <span aria-hidden="true">›</span>')}</div><img src="./home-screen.webp?v=1.13.0" width="1600" height="1000" loading="lazy" alt="数据大屏显示预置巡检趋势、区域类别和复查待办"/></section>
    </div>
    <section class="home-assistant home-section"><div><p class="home-eyebrow">复核助手</p><h2>整理复核清单</h2></div><div><p>操作答疑、复核清单和近 7 天概览可直接使用。需要平台问答时，再接入 DeepSeek 等兼容服务。</p>${open("assistant", '打开复核助手 <span aria-hidden="true">›</span>')}<p class="home-fineprint">本地功能使用页面内的规则整理记录。平台 AI 为可选服务。</p></div></section>
    <section class="home-questions home-section" aria-labelledby="home-questions-title">
      <div><p class="home-eyebrow">使用说明</p><h2 id="home-questions-title">常见问题</h2><p>了解在线演示的范围和记录的保存方式。</p><a class="home-link" href="#guide">查看完整指南 <span aria-hidden="true">›</span></a></div>
      <div class="home-question-list">
        <details><summary>在线演示可以体验哪些操作？</summary><p>无需账号或安装，使用 12 条初始案例练习检测结果查看、人工复核、复查安排、报告导出和大屏展示。图片与标注为预设数据，不执行真实识别；演示修改留在独立空间，可随时重置。</p>${open("demo", '进入演示中心 <span aria-hidden="true">›</span>')}</details>
        <details><summary>怎样检测自己拍摄的作物图片？</summary><p>部署 Python 服务并配置有授权的 YOLO 作物检测模型。上传或拍照确认后，点击「开始检测」提交图片。支持的作物与病害取决于模型，结果需要人工复核。公开演示页可预览自己的图片。</p><a class="home-link" href="#guide">查看模型部署步骤 <span aria-hidden="true">›</span></a></details>
        <details><summary>记录存在哪里？换电脑还能看吗？</summary><p>巡检记录保存在当前浏览器，最多 30 条；不保存原图，也不会自动同步到其他设备。换设备前，请在「检测记录」导出 JSON 备份，再到新设备导入。原始照片请另外保存。</p></details>
        <details><summary>必须配置 AI 平台才能使用吗？</summary><p>不需要。复核助手中的操作答疑、复核清单和近 7 天概览可以直接使用。需要平台问答时，由管理员在服务端配置 DeepSeek 等兼容接口，核对发送预览后再提问。</p>${open("assistant", '查看复核助手 <span aria-hidden="true">›</span>')}</details>
      </div>
    </section>
    <footer class="home-footer"><div class="home-footer-inner"><p>在线演示使用原创插画和预置记录。识别自己的作物图片，需要部署 YOLO 模型服务。<br>主视觉场景摄影来自 <a href="https://unsplash.com/photos/sYffw0LNr7s" target="_blank" rel="noopener">Unsplash</a>，按 <a href="https://unsplash.com/license" target="_blank" rel="noopener">Unsplash License</a> 使用。</p><div class="home-footer-row"><span>禾镜 FieldLens · 作物视觉巡检工作台</span><div><a href="#about">项目说明</a><a href="#demo">演示中心</a><a href="#login">账号登录</a><a href="https://github.com/GuHang2011/fieldlens" target="_blank" rel="noopener">GitHub ↗</a></div>${themeControl("home-theme")}</div></div></footer>
  </div>`;
  main.querySelectorAll("[data-home-demo]").forEach((link) => {
    link.onclick = (event) => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey)
        return;
      event.preventDefault();
      enterDemo(link.dataset.homeDemo);
      window.scrollTo(0, 0);
    };
    // A new tab should enter the same independent demo space.
    const url = new URL(location.href);
    url.searchParams.set("demo", "1");
    url.hash = link.dataset.homeDemo;
    link.href = url.pathname + url.search + url.hash;
  });
  const showWorkflow = () => {
    const workflow = main.querySelector("#home-features");
    workflow.focus({ preventScroll: true });
    workflow.scrollIntoView({
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "instant"
        : "smooth",
    });
  };
  main.querySelector("#home-explore").onclick = showWorkflow;
  main.querySelector("#home-flow").onclick = showWorkflow;
  main.querySelector("#home-skip").onclick = (event) => {
    event.preventDefault();
    main.querySelector("#home-content").focus();
  };
  bindThemeControls(main);
}
