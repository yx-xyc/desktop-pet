// 桌宠的大脑：状态机 + 游动 + 点击/拖拽 + 声音
(async () => {
  const cfg = await pet.getConfig();
  const img = document.getElementById('pet');

  // ---------- 素材加载 ----------
  const cache = {};
  async function asset(name) {
    if (!name) return null;
    if (!(name in cache)) cache[name] = await pet.loadAsset(name);
    return cache[name];
  }
  const allStates = [cfg.idle, cfg.swim, cfg.drag, ...(cfg.interactions || []), ...(cfg.actions || [])].filter(Boolean);
  for (const s of allStates) {
    await asset(s.image);
    for (const snd of s.sounds || []) await asset(snd);
  }
  const fallbackImage = cache[cfg.idle?.image] || cache[cfg.swim?.image];

  // ---------- 声音 ----------
  let muted = false;
  let current = null;
  let actx = null;
  const volume = cfg.volume ?? 0.6;
  pet.onMuted((v) => { muted = v; if (v && current) current.pause(); });

  // 素材里没放声音文件时，用一个合成的"啵"代替，方便先试效果
  function blip(seed) {
    actx ||= new AudioContext();
    const t = actx.currentTime;
    const o = actx.createOscillator();
    const g = actx.createGain();
    const base = 500 + (seed % 7) * 90;
    o.type = 'sine';
    o.frequency.setValueAtTime(base, t);
    o.frequency.exponentialRampToValueAtTime(base * 1.8, t + 0.08);
    o.frequency.exponentialRampToValueAtTime(base * 0.9, t + 0.18);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.25 * volume, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
    o.connect(g).connect(actx.destination);
    o.start(t);
    o.stop(t + 0.25);
  }

  function playSound(state) {
    if (muted || !state?.sounds?.length) return;
    const name = pick(state.sounds);
    const url = cache[name];
    if (!url) return blip([...name].reduce((a, c) => a + c.charCodeAt(0), 0));
    if (current) current.pause();
    current = new Audio(url);
    current.volume = volume;
    current.play().catch(() => {});
  }

  // ---------- 工具 ----------
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  const rand = (a, b) => a + Math.random() * (b - a);
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  function show(state) {
    const url = cache[state?.image] || fallbackImage;
    if (url && img.src !== url) img.src = url;
  }

  // ---------- 位置与游动 ----------
  const SIZE = cfg.size || 160;
  let bounds = await pet.getBounds();
  let [x, y] = await pet.getPos();
  let vx = 0, vy = 0;
  let target = null;
  let facing = 1;          // 1 = 朝右, -1 = 朝左
  let mode = 'idle';       // idle | swim | busy | drag
  let t0 = performance.now();

  function randomTarget() {
    const d = pick(bounds.displays);
    return {
      x: rand(d.x, d.x + d.width - SIZE),
      y: rand(d.y, d.y + d.height - SIZE),
    };
  }

  function startSwim() {
    mode = 'swim';
    target = randomTarget();
    show(cfg.swim);
    if (Math.random() < (cfg.swim?.soundChance ?? 0.3)) playSound(cfg.swim);
  }

  let busyToken = 0;
  async function doState(state) {
    const token = ++busyToken;
    mode = 'busy';
    vx = vy = 0;
    show(state);
    playSound(state);
    await sleep(state.duration || 1500);
    if (mode === 'busy' && token === busyToken) goIdle();
  }

  let idleTimer = null;
  function goIdle() {
    mode = 'idle';
    show(cfg.idle);
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => {
      if (mode !== 'idle') return;
      if (cfg.actions?.length && Math.random() < (cfg.actionChance ?? 0.35)) {
        doState(pick(cfg.actions));
      } else {
        startSwim();
      }
    }, rand(1500, 4500));
  }

  function applyTransform() {
    const flip = (cfg.faceRight === false ? -facing : facing);
    const tilt = mode === 'swim' ? Math.max(-15, Math.min(15, vy * 6)) * facing : 0;
    img.style.transform = `scaleX(${flip}) rotate(${tilt}deg)`;
  }

  const maxSpeed = cfg.swimSpeed ?? 1.6;
  let lastFrame = performance.now();
  function tick(now) {
    const dt = Math.min(3, (now - lastFrame) / 16.67); // 以 60fps 为 1
    lastFrame = now;

    if (mode === 'swim' && target) {
      const dx = target.x - x, dy = target.y - y;
      const dist = Math.hypot(dx, dy);
      if (dist < 4) {
        goIdle();
      } else {
        // 像鱼一样：慢慢转向目标，接近时减速
        const want = Math.min(maxSpeed, dist / 40 + 0.3);
        vx += ((dx / dist) * want - vx) * 0.04 * dt;
        vy += ((dy / dist) * want - vy) * 0.04 * dt;
        x += vx * dt;
        y += vy * dt;
        if (Math.abs(vx) > 0.15) facing = vx > 0 ? 1 : -1;
      }
    }

    if (mode !== 'drag') {
      // 上下轻轻浮动
      const bob = Math.sin((now - t0) / 500) * (cfg.bobAmount ?? 4);
      pet.setPos(x, y + bob);
    }
    applyTransform();
    requestAnimationFrame(tick);
  }

  // ---------- 鼠标：点击 / 拖拽 / 穿透 ----------
  // 只有点在角色不透明的像素上才算点中，透明部分让鼠标穿过去
  const hit = document.createElement('canvas');
  const hctx = hit.getContext('2d', { willReadFrequently: true });
  hit.width = hit.height = SIZE;

  function isOpaqueAt(cx, cy) {
    if (!img.complete || !img.naturalWidth) return false;
    const r = img.getBoundingClientRect();
    if (cx < r.left || cx > r.right || cy < r.top || cy > r.bottom) return false;
    try {
      // object-fit: contain 的实际绘制区域
      const s = Math.min(SIZE / img.naturalWidth, SIZE / img.naturalHeight);
      const w = img.naturalWidth * s, h = img.naturalHeight * s;
      const ox = (SIZE - w) / 2, oy = (SIZE - h) / 2;
      const flipped = img.style.transform.includes('scaleX(-1)');
      const px = flipped ? SIZE - cx : cx;
      hctx.clearRect(0, 0, SIZE, SIZE);
      hctx.drawImage(img, ox, oy, w, h);
      return hctx.getImageData(Math.floor(px), Math.floor(cy), 1, 1).data[3] > 20;
    } catch {
      return true;
    }
  }

  let ignoring = null;
  function setIgnore(v) {
    if (v === ignoring) return;
    ignoring = v;
    pet.setIgnoreMouse(v);
  }
  setIgnore(true);

  let press = null; // 按下时的信息

  window.addEventListener('mousemove', (e) => {
    if (mode === 'drag') return;
    if (press) {
      if (Math.hypot(e.screenX - press.sx, e.screenY - press.sy) > 4) {
        mode = 'drag';
        img.classList.add('dragging');
        show(cfg.drag);
        playSound(cfg.drag);
        pet.dragStart(press.ox, press.oy);
      }
      return;
    }
    setIgnore(!isOpaqueAt(e.clientX, e.clientY));
  });

  img.addEventListener('mousedown', (e) => {
    if (e.button !== 0) return;
    press = { sx: e.screenX, sy: e.screenY, ox: e.clientX, oy: e.clientY };
  });

  window.addEventListener('mouseup', async (e) => {
    if (e.button !== 0 || !press) return;
    press = null;
    if (mode === 'drag') {
      pet.dragEnd();
      img.classList.remove('dragging');
      [x, y] = await pet.getPos();
      bounds = await pet.getBounds();
      goIdle();
    } else {
      // 点击互动
      img.classList.remove('pop');
      void img.offsetWidth;
      img.classList.add('pop');
      if (cfg.interactions?.length) doState(pick(cfg.interactions));
    }
  });

  img.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    pet.contextMenu();
  });

  pet.onRecenter(async () => {
    bounds = await pet.getBounds();
    const d = bounds.displays[0];
    x = d.x + d.width / 2 - SIZE / 2;
    y = d.y + d.height / 2 - SIZE / 2;
    goIdle();
  });

  goIdle();
  requestAnimationFrame(tick);
})();
