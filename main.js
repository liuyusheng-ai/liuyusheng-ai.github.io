(() => {
  "use strict";

  const $ = selector => document.querySelector(selector);
  const $$ = selector => Array.from(document.querySelectorAll(selector));
  const html = document.documentElement;
  const viewport = $("#world");
  const sections = $$("main > section");
  const menu = $("#menu");
  const menuButton = $(".menu-button");
  const mode = $("#mode");
  const intro = $("#intro");
  const progress = $(".load-value");
  const hud = $(".hud-number");
  const title = $(".hud-title");
  const rail = $(".hud-track");
  const menuLinks = $$("#menu a");
  const cursor = $("#cursor");
  const dot = cursor.querySelector("b");
  const ring = cursor.querySelector("i");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const fine = matchMedia("(hover: hover) and (pointer: fine)");
  const portrait = matchMedia("(orientation: portrait)");
  const url = new URL(location.href);
  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
  const mix = (a, b, t) => a + (b - a) * t;
  const ease = t => (t = clamp(t)) * t * (3 - 2 * t);
  const pad = n => String(n).padStart(2, "0");
  let immersive = false, sequence, cause = "", chapter = -1;
  let bounds, width, height, total, layoutDirty = true;
  let scroll = scrollY, cursorFrame = 0, noticeTimer, loaderFrame, observer;
  const pointer = {x: innerWidth * .5, y: innerHeight * .5, present: false};
  const animations = new Set();
  // 缓存文档坐标，原生滚动不做劫持。详情展开和视口变化会使坐标失效。
  function measure() {
    width = document.documentElement.clientWidth;
    height = innerHeight;
    const y = scrollY;
    bounds = sections.map(section => {
      const {top, bottom} = section.getBoundingClientRect();
      return {top: top + y, bottom: bottom + y};
    });
    total = Math.max(1, bounds.at(-1).bottom - height);
    layoutDirty = false;
  }
  // 仍按下一章的上沿推进。长案例展开时，阅读正文不会推进镜头。
  function sectionPhase() {
    let phase = 0;
    const mobile = portrait.matches;
    for (let i = 1; i < bounds.length; i++) {
      const edge = (bounds[i].top - scroll) / height;
      if (edge >= .95) break;
      const offset = mobile && (sections[i].classList.contains("case") || sections[i].id === "contact") ? .95 : .9;
      phase += ease((offset - edge) / (mobile ? .51 : .8));
    }
    return Math.min(phase, bounds.length - 1);
  }
  function setChapter(i) {
    if (chapter === i) return;
    chapter = i;
    hud.textContent = pad(i + 2);
    title.textContent = sections[i]?.dataset.label ?? "加载";
    menuLinks.forEach((link, index) => {
      link.classList.toggle("current", index === i + 1);
      if (index === i + 1) link.setAttribute("aria-current","location");
      else link.removeAttribute("aria-current");
    });
  }
  function track() {
    const resized = layoutDirty;
    if (resized) measure();
    scroll = scrollY;
    html.classList.toggle("reading",scroll>height*.11 && scroll<total-height*.1);
    const active = bounds.reduce((n, b, i) => b.top <= scroll + height * .5 ? i : n, 0);
    // 短刻度标出本章从进入到离开视口中线的区间。展开详情后按实际长度重算。
    if (resized || chapter !== active) {
      const range = bounds[active];
      rail.style.setProperty("--from", 100 * clamp((range.top - height / 2) / total) + "%");
      rail.style.setProperty("--to", 100 * clamp((range.bottom - height / 2) / total) + "%");
    }
    if (intro.hidden || intro.style.visibility === "hidden") setChapter(active);
    sequence?.update(sectionPhase(), resized);
    rail.style.setProperty("--read", clamp(scroll / total));
  }
  function invalidate() {
    if (!layoutDirty) requestAnimationFrame(track);
    layoutDirty = true;
  }
  addEventListener("scroll", track, {passive:true});
  addEventListener("resize", invalidate);
  const sizeObserver = new ResizeObserver(invalidate);
  sections.forEach(s => sizeObserver.observe(s));
  track();

  function setMenu(open, restore = true) {
    if (open) {
      // 锚点跳转与菜单打开可能发生在同一帧，先同步章节，再把焦点交给当前项。
      track();
      sequence?.ripples.clear();
    }
    menu.hidden = !open;
    $("main").inert = open;
    $(".skip").inert = mode.inert = open;
    html.classList.toggle("menu-open", open);
    menuButton.setAttribute("aria-expanded", String(open));
    menuButton.setAttribute("aria-label", open ? "关闭菜单" : "打开菜单");
    if (open) menu.querySelector(".current")?.focus();
    else if (restore) menuButton.focus({preventScroll:true});
    sequence?.refresh();
  }
  menuButton.hidden = false;
  menuButton.addEventListener("click", () => setMenu(menu.hidden));
  // 焦点进入页面就让出幕布。加载和计时继续，避免切换焦点时蓝幕反复盖回来。
  document.addEventListener("focusin", e => {
    if (!intro.hidden && !intro.style.visibility && e.target.matches(":focus-visible")) {
      intro.style.visibility = "hidden";
      track();
    }
  });
  addEventListener("keydown", e => {
    if (e.key === "Escape" && !menu.hidden) setMenu(false);
    if (e.key !== "Tab" || menu.hidden) return;
    const first = $(".wordmark"), last = menuLinks.at(-1);
    if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
  });
  for (const link of $$('a[href^="#"]')) link.addEventListener("click", e => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    if (!menu.hidden) setMenu(false, false);
    const replay = link.hash === "#intro";
    const target = replay ? $("#home") : $(link.hash);
    if (location.hash !== "#" + target.id) history.pushState(null, "", "#" + target.id);
    target.tabIndex = -1;
    target.focus({preventScroll:true});
    target.scrollIntoView({behavior:immersive && !replay ? "smooth" : "instant"});
    if (replay && immersive) playIntro();
  });

  function showNotice(message) {
    const n = $("#notice");
    n.hidden = false;
    n.textContent = message;
    clearTimeout(noticeTimer);
    noticeTimer = setTimeout(() => n.hidden = true, 4600);
  }
  // 未提供 PDF 时保留下载位置，避免访客收到空文件或错误页面。
  $('.links [download][aria-disabled="true"]')?.addEventListener("click", e => {
    e.preventDefault();
    showNotice("简历文件暂未上传，可通过邮箱联系我。");
  });
  function labelMode() {
    mode.hidden = false;
    mode.querySelector("span").textContent = immersive || cause ? "简洁模式" : "沉浸模式";
    mode.querySelector("use").setAttribute("href", immersive ? "#flat" : "#cube");
    mode.setAttribute("aria-label", cause ? "当前为简洁模式，查看原因" : "切换到" + mode.textContent.trim());
  }
  mode.addEventListener("click", () => {
    if (cause) return showNotice(cause);
    if (immersive) url.searchParams.set("lite", "");
    else url.searchParams.delete("lite");
    url.hash = sections[Math.max(0,chapter)].id;
    location.replace(url.href);
  });

  function follow() {
    if (!pointer.present || !immersive) return;
    let x = pointer.ringX ?? pointer.x, y = pointer.ringY ?? pointer.y;
    function frame() {
      x = mix(x, pointer.x, .22);
      y = mix(y, pointer.y, .22);
      pointer.ringX=x; pointer.ringY=y;
      ring.style.transform = 'translate3d(' + x + 'px,' + y + 'px,0)';
      cursorFrame = Math.hypot(x-pointer.x,y-pointer.y) > .15 ? requestAnimationFrame(frame) : 0;
    }
    frame();
  }
  function hideCursor() {
    sequence?.ripples.clear();
    html.classList.remove("pointer");
    cursor.classList.remove("over", "pressed");
    pointer.present = false;
    pointer.ringX=pointer.ringY=undefined;
    cancelAnimationFrame(cursorFrame);
    cursorFrame = 0;
  }
  const actionable = "a[href]:not([aria-disabled=true]), button:enabled, summary";
  function point(e) {
    if (!immersive || !fine.matches || e.pointerType !== "mouse") {
      if (pointer.present) hideCursor();
      return;
    }
    pointer.x = e.clientX;
    pointer.y = e.clientY;
    if (!pointer.present) html.classList.add("pointer");
    pointer.present = true;
    dot.style.transform = 'translate3d(' + pointer.x + 'px,' + pointer.y + 'px,0)';
    const over = !!e.target.closest(actionable);
    cursor.classList.toggle("over", over);
    cursor.classList.toggle("pressed", over && !!(e.buttons & 1));
    if (!over && intro.hidden && menu.hidden && !document.hidden) {
      if (e.type === "pointermove") sequence?.ripples.add(pointer.x, pointer.y);
      else if (e.type === "pointerdown" && e.button === 0) (sequence?.ripples.drop ?? sequence?.ripples.add)?.(pointer.x, pointer.y);
    }
    if (!cursorFrame) follow();
  }
  for (const type of ["pointermove", "pointerdown", "pointerup"]) addEventListener(type, point, {passive:true});
  // 滚动和开关菜单也会改变静止指针下的目标。
  addEventListener("pointerover", e => { if (pointer.present) point(e); }, {passive:true});
  addEventListener("pointercancel", hideCursor);
  addEventListener("keydown", e => { if (pointer.present && e.key === "Tab") hideCursor(); });
  fine.addEventListener("change", hideCursor);
  document.addEventListener("pointerleave", hideCursor);
  window.addEventListener("blur", hideCursor);

  function animate(el, frames, timing) {
    const animation = el.animate(frames,timing);
    animations.add(animation);
    animation.onfinish = animation.oncancel = () => animations.delete(animation);
    return animation;
  }
  function reveals() {
    observer?.disconnect();
    observer = new IntersectionObserver(entries => {
      let order = 0;
      for (const {target, isIntersecting} of entries) {
        if (!isIntersecting || !immersive) continue;
        observer.unobserve(target);
        if (target.matches(":focus-within") || (intro.style.visibility === "hidden" && target.closest("#home"))) continue;
        // 保留事实值，避免截图或辅助技术读到滚动计数的中间值。
        if (target.classList.contains("numbers")) {
          [...target.children].forEach((item, i) => animate(item,
            [{opacity:0, transform:"translateY(16px)"},{opacity:1, transform:"translateY(0)"}],
            {duration:440, delay:42*i, easing:"ease-out", fill:"backwards"}));
          continue;
        }
        // 慢滚时第一行可能单独停留很久，让下划线随它所在的第二行触发。
        if (target.matches(".manifesto span") && target.querySelector("path")) target.classList.add("draw");
        // 每行一层遮罩，依次展开。保留原有的排版、可选择文字与语义。
        const lh = parseFloat(getComputedStyle(target).lineHeight);
        const lines = Math.max(1,Math.round(target.offsetHeight/lh));
        const rows = Array.from({length:lines}, (_,i) => i);
        const frames = [0,.25,.5,.75,1].map(t => {
          const frame = {
            transform: 'translateY(' + (1-t)*Math.min(70,lh*.76) + 'px)',
            opacity: Math.min(1,t*1.65)
          };
          if (lines===1) frame.clipPath='inset(-8% -8% '+(100-t*114)+'% -8%)';
          else {
            frame.maskImage=rows.map(()=>'linear-gradient(#000 0 0)').join();
            frame.maskRepeat="no-repeat";
            frame.maskPosition=rows.map(i=>'0 '+i*lh+'px').join();
            frame.maskSize=rows.map(i=>'100% '+(lh+1)*clamp(t*(1+lines*.22)-i*.22)+'px').join();
          }
          return frame;
        });
        animate(target,frames,{duration:720+lines*60,delay:Math.min(5,order++)*78,easing:"cubic-bezier(.18,.76,.21,1)",fill:"backwards"});
      }
    }, {threshold:.08});
    $$(".reveal, .numbers").forEach(el=>observer.observe(el));
  }
  // 同一标签页里只自动播放一次开场；菜单里的“播放开场”不受影响。
  const introKey = "lys-intro";
  const introSeen = () => { try { return sessionStorage.getItem(introKey) === "1"; } catch { return false; } };
  function playIntro() {
    sequence.ripples.clear();
    cancelAnimationFrame(loaderFrame);
    intro.getAnimations({subtree:true}).forEach(a => a.cancel());
    intro.style.visibility = "";
    intro.hidden = false;
    setChapter(-1);
    const start = performance.now();
    const bar = $(".load-line"), seed = $(".seed");
    let shown = 0, previous = start, displayed = -1, size = .06;
    function load(now) {
      if (!immersive) return;
      // 仅平滑已经完成的部分。横竖屏切换时保留读数，等新序列追上。
      const target = sequence.preload;
      shown = Math.max(shown, Math.min(target, shown + (now - previous) / 380));
      previous = now;
      const n = Math.floor(100 * shown);
      if (n !== displayed) {
        displayed = n;
        progress.textContent = String(n).padStart(3,"0");
        size = .06 + .94 * ease(shown);
        seed.style.transform = "scale(" + size + ")";
        bar.style.transform = "scaleX(" + shown + ")";
      }
      // 慢网也要能阅读。已有画面时最多再等 2 秒就揭幕，后台继续补帧，不虚报 100。
      const waited = now - start;
      if (shown < 1 && waited < 6000 && !(sequence.painted && waited >= 2000)) loaderFrame = requestAnimationFrame(load);
      else if (!sequence.painted) fallback("序列加载超时，已显示简洁模式。");
      else fall();
    }
    // 保持水滴清晰到触线，再用最后 60ms 压扁、淡出。读数在水滴经过前让开。
    function fall() {
      const depth = Math.max(0, bar.getBoundingClientRect().top - seed.getBoundingClientRect().bottom);
      animate(seed, [
        {transform:"scale(" + size + ")", easing:"cubic-bezier(.11,0,.5,0)"},
        {transform:"translateY(" + depth + "px) scale(" + size * .88 + "," + size * 1.16 + ")", opacity:1, offset:.8},
        {transform:"translateY(" + depth + "px) scale(" + size * 1.5 + "," + size * .15 + ")", opacity:0}
      ], {duration:300, fill:"forwards"});
      animate(progress, [{opacity:1},{opacity:0}], {duration:85, easing:"ease-out", fill:"forwards"});
      const curtain = animate(intro, [{transform:"translateY(0)"},{transform:"translateY(-101%)"}],
        {duration:360,delay:205,easing:"cubic-bezier(.7,0,.2,1)",fill:"backwards"});
      curtain.addEventListener("finish",()=>{
        intro.hidden = true;
        intro.getAnimations({subtree:true}).forEach(a => a.cancel());
        try { sessionStorage.setItem(introKey, "1"); } catch {}
        track();
      });
      setTimeout(()=>{ if (immersive) reveals(); },300);
    }
    load(start);
  }
  // 原生 lazy 在快网下会预取好几屏。保留图位与无脚本回退，只提前开放邻近的图片。
  function deferStills() {
    if (!window.IntersectionObserver) return;
    const nearby = new IntersectionObserver(entries => {
      for (const {target, isIntersecting} of entries) {
        if (!isIntersecting) continue;
        target.querySelector(".still").hidden = false;
        nearby.unobserve(target);
      }
    }, {rootMargin: "320px 0px"});
    for (const image of $$(".still")) {
      if (image.complete) continue;
      image.hidden = true;
      nearby.observe(image.parentElement);
    }
  }
  function fallback(reason) {
    immersive = false;
    cause = reason;
    intro.hidden = true;
    html.classList.remove("immersive");
    html.classList.add("lite");
    deferStills();
    sequence?.dispose();
    sequence = null;
    observer?.disconnect();
    cancelAnimationFrame(loaderFrame);

    for (const a of animations) a.cancel();

    hideCursor();
    labelMode();
    invalidate();
  }
  function start() {
    if (reduced.matches) return fallback("系统已开启减少动态效果。关闭该选项后可切换至沉浸模式。");
    if (url.searchParams.has("lite")) return fallback("");
    // 沿用 WebGL2 的降级条件。探测用独立画布，主画布只合成离线帧。
    let gl;
    try { gl = document.createElement("canvas").getContext("webgl2"); } catch {}
    if (!gl) return fallback("浏览器当前无法使用 WebGL2，已显示简洁模式。");
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    const ctx = viewport.getContext("2d");
    if (!ctx) return fallback("画布不可用，已显示简洁模式。");
    immersive = true;
    html.classList.replace("lite","immersive");
    labelMode();
    sequence = createSequence(ctx);
    invalidate();
    if ((location.hash && location.hash !== "#home") || introSeen()) reveals();
    else playIntro();
  }
  reduced.addEventListener("change", () => {
    if (reduced.matches) fallback("系统已开启减少动态效果，已切换为简洁模式。");
    else { cause = ""; labelMode(); }
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) hideCursor();
    sequence?.refresh();
  });
  portrait.addEventListener("change", invalidate);
  start();

  // 仅在水景停稳时，从当前画布取两圈相反偏移的倒影。小画布按需复用，
  // 不读回像素，不重画整幅序列。换帧、离开页面或最后一圈消失即停。
  function createRipples() {
    const pool = [];
    const half = 112, depth = 40, tilt = .32;
    let waterY = Infinity, raf = 0, previous;

    function clear(line = waterY) {
      waterY = line;
      cancelAnimationFrame(raf);
      raf = 0;
      previous = null;
      for (const {canvas} of pool) canvas.hidden = true;
    }
    function draw(now) {
      raf = 0;
      let active = false;
      for (const {canvas, ctx, patch, start} of pool) {
        if (canvas.hidden) continue;
        const t = clamp((now - start) / 900);
        if (t >= 1) { canvas.hidden = true; continue; }
        active = true;
        const r = 15 + 92 * (1 - (1 - t) ** 1.6);
        const strength = ease(t / .12) * (1 - t) ** 1.35;
        ctx.clearRect(-half, -depth / tilt, 2 * half, 2 * depth / tilt);
        for (const sign of [-1, 1]) {
          const outer = sign > 0 ? r : r - 7;
          ctx.save();
          ctx.beginPath();
          ctx.arc(0, 0, outer, 0, 2 * Math.PI);
          ctx.arc(0, 0, outer - 7, 0, 2 * Math.PI, true);
          ctx.clip("evenodd");
          ctx.globalAlpha = strength * .85;
          ctx.drawImage(patch.canvas, -half, (-depth + sign * 5 * strength) / tilt,
            half * 2, depth * 2 / tilt);
          ctx.restore();
        }
        const edge = ctx.createRadialGradient(0, 0, r - 14, 0, 0, r);
        edge.addColorStop(0, "transparent");
        edge.addColorStop(.3, "#f3fcff8c");
        edge.addColorStop(.7, "#174a8a52");
        edge.addColorStop(1, "transparent");
        ctx.fillStyle = edge;
        ctx.globalAlpha = strength;
        ctx.fillRect(-r, -r, 2 * r, 2 * r);
      }
      if (active) raf = requestAnimationFrame(draw);
    }
    function add(x, y) {
      if (y - depth < waterY || reduced.matches) return;
      const start = performance.now();
      if (previous && !previous.canvas.hidden &&
        (start - previous.start < 280 || Math.hypot(x - previous.x, y - previous.y) < 30)) return;
      let wave = pool.find(item => item.canvas.hidden);
      if (!wave) {
        if (pool.length >= 3) return;
        const canvas = document.createElement("canvas");
        const ctx = canvas.getContext("2d");
        const patch = document.createElement("canvas").getContext("2d");
        if (!ctx || !patch) return;
        canvas.className = "water-ring";
        canvas.setAttribute("aria-hidden", "true");
        canvas.width = patch.canvas.width = half * 3;
        canvas.height = patch.canvas.height = depth * 3;
        canvas.style.width = half * 2 + "px";
        canvas.style.height = depth * 2 + "px";
        ctx.setTransform(1.5, 0, 0, 1.5 * tilt, canvas.width / 2, canvas.height / 2);
        viewport.after(canvas);
        wave = {canvas, ctx, patch};
        pool.push(wave);
      }
      previous = Object.assign(wave, {x, y, start});
      // 每圈只在触发时取一次小块，后续动画不再从全屏画布复制。
      const sx = viewport.width / width, sy = viewport.height / height;
      const {canvas, patch} = wave;
      patch.clearRect(0, 0, canvas.width, canvas.height);
      patch.drawImage(viewport, (x - half) * sx, (y - depth) * sy, half * 2 * sx, depth * 2 * sy,
        0, 0, canvas.width, canvas.height);
      wave.canvas.style.transform = `translate3d(${x - half}px,${y - depth}px,0)`;
      wave.canvas.hidden = false;
      if (!raf) raf = requestAnimationFrame(draw);
    }
    return {add, clear, dispose() {
      clear();
      pool.forEach(({canvas}) => canvas.remove());
    }};
  }

  // 12-13 用户反馈：点击水滴只是叠在画面上的动效，没有落进背景。
  // 改成真实水面：在当前背景帧上跑一层波动方程（WebGL2），点击处落下一滴雨，
  // 波纹折射后面的画面并带一点高光；鼠标划过留下细小的波纹。只作用在水面以下。
  // 竖直方向波速乘以透视压缩系数，圆形涟漪在画面里是贴着水面的椭圆。
  // 不支持 WebGL2 浮点渲染时退回原来的叠加涟漪。
  function createWater() {
    const canvas = document.createElement("canvas");
    let gl;
    try { gl = canvas.getContext("webgl2", {alpha:true, premultipliedAlpha:false, antialias:false, depth:false}); } catch {}
    if (!gl || !gl.getExtension("EXT_color_buffer_float")) return null;
    canvas.className = "water-fx";
    canvas.setAttribute("aria-hidden", "true");
    canvas.hidden = true;
    viewport.after(canvas);
    const tilt = .34, scale = 3;
    const vs = `#version 300 es
      out vec2 uv;
      void main() { vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); uv = p; gl_Position = vec4(p * 2. - 1., 0., 1.); }`;
    const sim = `#version 300 es
      precision highp float;
      uniform sampler2D s; uniform vec2 px; uniform vec4 drop; uniform vec2 size;
      in vec2 uv; out vec4 o;
      void main() {
        vec2 c = texture(s, uv).rg;
        float l = texture(s, uv - vec2(px.x, 0.)).r, r = texture(s, uv + vec2(px.x, 0.)).r;
        float d = texture(s, uv - vec2(0., px.y)).r, u = texture(s, uv + vec2(0., px.y)).r;
        float lap = (l + r - 2. * c.r) + ${(tilt * tilt).toFixed(4)} * (u + d - 2. * c.r);
        float h = (2. * c.r - c.g + .5 * lap) * .987;
        if (drop.z != 0.) {
          vec2 q = (uv - drop.xy) * size / vec2(1., ${tilt.toFixed(3)}) / drop.w;
          h -= drop.z * exp(-dot(q, q) * 2.5);
        }
        o = vec4(h, c.r, 0., 1.);
      }`;
    const show = `#version 300 es
      precision highp float;
      uniform sampler2D s, bg; uniform vec2 px; uniform float line;
      in vec2 uv; out vec4 o;
      void main() {
        float l = texture(s, uv - vec2(px.x, 0.)).r, r = texture(s, uv + vec2(px.x, 0.)).r;
        float d = texture(s, uv - vec2(0., px.y)).r, u = texture(s, uv + vec2(0., px.y)).r;
        vec2 g = vec2(r - l, u - d);
        vec3 col = texture(bg, uv + g * vec2(.045, .03)).rgb;
        float lit = clamp(dot(g, vec2(-.55, .85)) * 9., -1., 1.);
        col += lit > 0. ? vec3(.93, .97, 1.) * lit * .42 : vec3(.09, .29, .54) * lit * .32;
        float mask = 1. - smoothstep(line - .045, line, uv.y);
        o = vec4(col, mask * clamp(length(g) * 260., 0., 1.));
      }`;
    function program(fs) {
      const p = gl.createProgram();
      for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
        const sh = gl.createShader(type);
        gl.shaderSource(sh, src);
        gl.compileShader(sh);
        gl.attachShader(p, sh);
      }
      gl.linkProgram(p);
      return gl.getProgramParameter(p, gl.LINK_STATUS) ? p : null;
    }
    const simP = program(sim), showP = program(show);
    if (!simP || !showP) { canvas.remove(); return null; }
    const loc = (p, n) => gl.getUniformLocation(p, n);
    function texture(w, h, float) {
      const t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      if (float) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG16F, w, h, 0, gl.RG, gl.HALF_FLOAT, null);
      return t;
    }
    let state = [], fbo = [], bg = null, sw = 0, sh = 0, raf = 0, until = 0, waterY = Infinity, line = 0;
    const queue = [];
    let previous = null;
    function setup() {
      const w = Math.max(32, Math.round(width / scale)), h = Math.max(32, Math.round(height / scale));
      if (w === sw && h === sh) return;
      sw = w; sh = h;
      for (const t of state) gl.deleteTexture(t);
      for (const f of fbo) gl.deleteFramebuffer(f);
      state = [texture(w, h, true), texture(w, h, true)];
      fbo = state.map(t => {
        const f = gl.createFramebuffer();
        gl.bindFramebuffer(gl.FRAMEBUFFER, f);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
        return f;
      });
    }
    function reset() {
      for (const f of fbo) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, f);
        gl.clearColor(0, 0, 0, 1);
        gl.clear(gl.COLOR_BUFFER_BIT);
      }
    }
    function step() {
      const d = queue.shift();
      gl.useProgram(simP);
      gl.viewport(0, 0, sw, sh);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo[1]);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, state[0]);
      gl.uniform1i(loc(simP, "s"), 0);
      gl.uniform2f(loc(simP, "px"), 1 / sw, 1 / sh);
      gl.uniform2f(loc(simP, "size"), sw, sh);
      gl.uniform4f(loc(simP, "drop"), d ? d.x : 0, d ? d.y : 0, d ? d.amount : 0, d ? d.radius : 1);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      state.reverse();
      fbo.reverse();
    }
    function frame(now) {
      raf = 0;
      if (now > until && !queue.length) return clear();
      step();
      step();
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.useProgram(showP);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, state[0]);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, bg);
      gl.uniform1i(loc(showP, "s"), 0);
      gl.uniform1i(loc(showP, "bg"), 1);
      gl.uniform2f(loc(showP, "px"), 1 / sw, 1 / sh);
      gl.uniform1f(loc(showP, "line"), line);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      raf = requestAnimationFrame(frame);
    }
    function start() {
      if (!canvas.hidden) return;
      setup();
      reset();
      canvas.width = viewport.width;
      canvas.height = viewport.height;
      canvas.style.width = width + "px";
      canvas.style.height = height + "px";
      if (!bg) bg = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, bg);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, viewport);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      canvas.hidden = false;
    }
    function push(x, y, amount, radius, life) {
      if (y < waterY + 6 || reduced.matches || gl.isContextLost()) return;
      start();
      line = 1 - waterY / height;
      queue.push({x: x / width, y: 1 - y / height, amount, radius: radius / scale});
      until = Math.max(until, performance.now() + life);
      if (!raf) raf = requestAnimationFrame(frame);
    }
    function add(x, y) {
      const now = performance.now();
      if (previous && now - previous.t < 40 && Math.hypot(x - previous.x, y - previous.y) < 18) return;
      previous = {x, y, t: now};
      push(x, y, .22, 9, 2600);
    }
    function drop(x, y) {
      push(x, y, 1.6, 15, 4200);
      setTimeout(() => push(x, y, -.5, 8, 4200), 110);
    }
    function clear(next = waterY) {
      waterY = next;
      cancelAnimationFrame(raf);
      raf = 0;
      queue.length = 0;
      until = 0;
      canvas.hidden = true;
    }
    canvas.addEventListener("webglcontextlost", e => { e.preventDefault(); clear(); });
    return {add, drop, clear, dispose() { clear(); canvas.remove(); }};
  }

  function createSequence(ctx) {
    const ripples = createWater() || createRipples();
    let current, raf = 0, phase = 0;
    const local = location.protocol === "file:";
    const unavailable = () => fallback("未能读取渲染序列，已显示简洁模式。");

    // 慢网下可能先用键盘打开菜单。至少画出首帧，避免加载器误判超时。
    const canPaint = () => immersive && !document.hidden && (menu.hidden || !current?.painted);
    function refresh() {
      if (raf || !canPaint()) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        if (canPaint()) current?.paint();
      });
    }

    function openSet(name) {
      const root = "assets/seq/" + name + "/";
      const controller = new AbortController();
      const {signal} = controller;
      const sources = [], ready = [], decoding = new Set();
      const offsets = [0];
      let fpp, target = 0, last = -1, finished = false;
      let batchDone = 0, batchSize = 1;
      function update() {
        if (!fpp) return;
        const i = Math.floor(phase);
        target = offsets[i] + (phase - i) * (fpp[i] ?? 0);
        refresh();
      }
      function nearest(list) {
        let best = -1;
        list.forEach((value, i) => {
          if (value && (best < 0 || Math.abs(i - target) < Math.abs(best - target))) best = i;
        });
        return best;
      }

      // 保留压缩 WebP，按需解码附近帧。避免整套正式帧常驻显存。
      async function decode(i) {
        if (i < 0 || !sources[i] || ready[i] || decoding.has(i) || decoding.size >= 3) return;
        decoding.add(i);
        try {
          const bitmap = await createImageBitmap(sources[i]);
          if (signal.aborted) bitmap.close();
          else ready[i] = bitmap;
        } catch {
          delete sources[i];
          if (finished && !signal.aborted && nearest(sources) < 0) unavailable();
        } finally {
          decoding.delete(i);
          if (!signal.aborted) refresh();
        }
      }

      function paint() {
        const near = nearest(sources);
        if (near < 0) return;
        const lo = Math.floor(target), hi = Math.ceil(target);
        decode(near);
        for (let d = 0; d <= 4; d++) {
          decode(lo - d);
          decode(hi + d);
        }
        const best = nearest(ready);
        if (best < 0) return;
        ready.forEach((bitmap, i) => {
          if (i !== best && Math.abs(i - target) > 6 && bitmap.close) {
            bitmap.close();
            delete ready[i];
          }
        });
        const blend = ready[lo] && ready[hi];
        const value = blend ? target : best;
        const ratio = Math.min(devicePixelRatio || 1, 1.5);
        const w = Math.round(width * ratio), h = Math.round(height * ratio);
        if (viewport.width !== w || viewport.height !== h) {
          viewport.width = w;
          viewport.height = h;
        } else if (value === last) return;
        last = value;
        function cover(frame) {
          const scale = Math.max(w / frame.width, h / frame.height);
          const dw = frame.width * scale, dh = frame.height * scale;
          ctx.drawImage(frame, (w - dw) / 2, (h - dh) / 2, dw, dh);
          return dh;
        }
        const dh = cover(ready[Math.floor(value)]);
        if (value % 1) {
          ctx.globalAlpha = value % 1;
          cover(ready[hi]);
          ctx.globalAlpha = 1;
        }
        // 以实际显示帧和 cover 裁切换算水面边界，避开落水、机芯和升起的水柱。
        const mobile = name === "mobile";
        let line = Infinity;
        if (value <= 1 || value >= offsets.at(-1) - 1) line = mobile ? .5 : .62;
        else if (Math.abs(value - offsets[1]) <= 1) line = mobile ? .36 : .48;
        else if (Math.abs(value - offsets[7]) <= 1) line = mobile ? .36 : .5;
        ripples.clear(((h - dh) / 2 + dh * line) * height / h);
      }

      async function fetchAsset(path) {
        const res = await fetch(root + path, {signal, cache:"no-cache"});
        if (!res.ok) throw new Error(path);
        return res;
      }

      async function load() {
        // 直接双击打开时浏览器禁止 fetch 本地文件，使用同一分镜表和原生图片。
        const manifest = local ? {frames:169, fpp:[32,32,16,16,16,16,16,24], ext:"webp"}
          : await (await fetchAsset("manifest.json")).json();
        if (signal.aborted) return;
        const {frames, ext} = manifest;
        if (ext !== "webp" || manifest.fpp.length !== sections.length - 1) throw new Error("manifest");
        for (const n of manifest.fpp) {
          if (!Number.isInteger(n) || n < 1) throw new Error("fpp");
          offsets.push(offsets.at(-1) + n);
        }
        if (offsets.at(-1) + 1 !== frames) throw new Error("frames");
        fpp = manifest.fpp;
        update();

        async function read(i) {
          const path = String(i).padStart(4, "0") + "." + ext;
          try {
            if (local || !window.createImageBitmap) {
              const img = new Image();
              img.src = root + path;
              await img.decode();
              if (!signal.aborted) ready[i] = sources[i] = img;
            } else {
              const blob = await (await fetchAsset(path)).blob();
              if (!signal.aborted) sources[i] = blob;
            }
            if (!signal.aborted) refresh();
          } catch { /* 单帧缺失，继续加载相邻帧。 */ }
        }

        const keys = [], rest = [];
        for (let i = 1; i < frames; i++) (i % 8 ? rest : keys).push(i);
        // 首批为首帧和每八帧一张的关键帧。容许单帧失败，用最近可用帧补位。
        batchSize = 1 + keys.length;
        await read(0);
        if (signal.aborted) return;
        await decode(0);
        batchDone++;
        for (const queue of [keys, rest]) {
          await Promise.all(Array.from({length:4}, async () => {
            while (queue.length && !signal.aborted) {
              if (queue === rest) queue.sort((a,b) => Math.abs(a-target) - Math.abs(b-target));
              await read(queue.shift());
              if (queue === keys) batchDone++;
            }
          }));
        }
        finished = true;
        if (!signal.aborted && nearest(sources) < 0) unavailable();
      }
      load().catch(() => { if (!signal.aborted) unavailable(); });
      return {name, update, paint,
        get painted() { return last >= 0; },
        get preload() { return Math.min(batchDone / batchSize, this.painted ? 1 : .99); },
        close() {
          controller.abort();
          ready.forEach(bitmap => bitmap.close?.());
        }
      };
    }

    return {refresh, ripples,
      get painted() { return current?.painted ?? false; },
      get preload() { return current?.preload ?? 0; },
      update(next, resized) {
        const name = portrait.matches ? "mobile" : "desktop";
        // 在章节内阅读时镜头静止，新解码的帧仍由 refresh 单独唤醒绘制。
        if (!resized && next === phase && name === current?.name) return;
        phase = next;
        if (name !== current?.name) {
          ripples.clear(Infinity);
          current?.close();
          ctx.clearRect(0, 0, viewport.width, viewport.height);
          current = openSet(name);
        }
        current.update();
      },
      dispose() {
        cancelAnimationFrame(raf);
        ripples.dispose();
        current?.close();
      }
    };
  }
})();
