// Office artwork adapted from small-cap-multi-agent-framework at 65dc474e.
const CELL = 8;
const GRID_W = 16;
const HEAD_ROOM = 4;
const BODY_H = 16;
const GRID_H = HEAD_ROOM + BODY_H;

// [startCol, endCol] per body row - a simple filled-blob silhouette shared
// by all four agents, like a species family; accessories + color tell them apart.
const BLOB_ROWS = [
  [5, 10], [3, 12], [2, 13], [1, 14], [1, 14], [0, 15], [0, 15], [0, 15],
  [0, 15], [0, 15], [0, 15], [1, 14], [1, 14], [2, 13], [3, 12], [5, 10],
];

function r(row) { return row + HEAD_ROOM; }

function drawBlob(ctx, colors) {
  ctx.fillStyle = colors.dark;
  BLOB_ROWS.forEach(([s, e], row) => {
    for (let col = s; col <= e; col++) ctx.fillRect(col * CELL, r(row) * CELL, CELL, CELL);
  });
  ctx.fillStyle = colors.body;
  BLOB_ROWS.forEach(([s, e], row) => {
    if (row === 0 || row === 15) return;
    for (let col = s + 1; col <= e - 1; col++) ctx.fillRect(col * CELL, r(row) * CELL, CELL, CELL);
  });
}

function drawEyes(ctx) {
  ctx.fillStyle = '#1a1730';
  ctx.fillRect(4 * CELL, r(6) * CELL, 2 * CELL, 2 * CELL);
  ctx.fillRect(10 * CELL, r(6) * CELL, 2 * CELL, 2 * CELL);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(4 * CELL, r(6) * CELL, CELL, CELL);
  ctx.fillRect(10 * CELL, r(6) * CELL, CELL, CELL);
}

function drawMagnifyingGlass(ctx) {
  ctx.fillStyle = '#2b2b40';
  ctx.fillRect(12 * CELL, r(11) * CELL, 2 * CELL, 2 * CELL);
  ctx.fillRect(13 * CELL, r(12) * CELL, 2 * CELL, 2 * CELL);
  ctx.fillRect(10 * CELL, r(8) * CELL, 4 * CELL, CELL);
  ctx.fillRect(10 * CELL, r(11) * CELL, 4 * CELL, CELL);
  ctx.fillRect(10 * CELL, r(8) * CELL, CELL, 4 * CELL);
  ctx.fillRect(13 * CELL, r(8) * CELL, CELL, 4 * CELL);
  ctx.fillStyle = '#bfe9ff';
  ctx.fillRect(11 * CELL, r(9) * CELL, 2 * CELL, 2 * CELL);
}

function drawChartBars(ctx) {
  ctx.fillStyle = '#123';
  const heights = [2, 3, 4, 3];
  heights.forEach((h, i) => {
    const col = 4 + i * 2;
    ctx.fillRect(col * CELL, r(13 - h) * CELL, CELL, h * CELL);
  });
  ctx.fillStyle = '#f4ffb0';
  heights.forEach((h, i) => {
    const col = 4 + i * 2;
    ctx.fillRect(col * CELL, r(13 - h) * CELL, CELL, CELL);
  });
}

function drawAntenna(ctx) {
  ctx.fillStyle = '#2b2b40';
  ctx.fillRect(7 * CELL, 0, 2 * CELL, 3 * CELL);
  ctx.fillStyle = '#ff8ad1';
  ctx.fillRect(6 * CELL, 0, 2 * CELL, 2 * CELL);
  ctx.fillStyle = '#2b2b40';
  ctx.fillRect(2 * CELL, 1 * CELL, 2 * CELL, CELL);
  ctx.fillRect(12 * CELL, 1 * CELL, 2 * CELL, CELL);
}

function drawCrown(ctx) {
  ctx.fillStyle = '#a3760a';
  ctx.fillRect(4 * CELL, 1 * CELL, 8 * CELL, CELL);
  ctx.fillStyle = '#ffd24d';
  ctx.fillRect(4 * CELL, 2 * CELL, 2 * CELL, CELL);
  ctx.fillRect(7 * CELL, 1 * CELL, 2 * CELL, 2 * CELL);
  ctx.fillRect(10 * CELL, 2 * CELL, 2 * CELL, CELL);
  ctx.fillRect(4 * CELL, 3 * CELL, 8 * CELL, CELL);
  ctx.fillStyle = '#ff5c5c';
  ctx.fillRect(7 * CELL, 3 * CELL, 2 * CELL, CELL);
}

const AGENTS = [
  {
    key: 'quality',
    role: 'Financial Data Quality Specialist',
    label: 'SCOUT',
    colors: { body: '#5cc8ff', dark: '#1f5f8b' },
    accessory: drawMagnifyingGlass,
    glow: '#5cc8ff',
  },
  {
    key: 'fundamentals',
    role: 'Quantitative Financial Analyst',
    label: 'ANALYST',
    colors: { body: '#5ce87a', dark: '#1f7a3a' },
    accessory: drawChartBars,
    glow: '#5ce87a',
  },
  {
    key: 'news',
    role: 'Market Intelligence Analyst',
    label: 'SCANNER',
    colors: { body: '#c97cff', dark: '#6a2f96' },
    accessory: drawAntenna,
    glow: '#c97cff',
  },
  {
    key: 'portfolio',
    role: 'Senior Portfolio Manager',
    label: 'MANAGER',
    colors: { body: '#ffd24d', dark: '#a3760a' },
    accessory: drawCrown,
    glow: '#ffd24d',
  },
];

const AGENT_BY_ROLE = Object.fromEntries(AGENTS.map(a => [a.role, a]));

function renderSprite(canvas, agent) {
  canvas.width = GRID_W * CELL;
  canvas.height = GRID_H * CELL;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  drawBlob(ctx, agent.colors);
  drawEyes(ctx);
  agent.accessory(ctx);
}

// ============================================================================
// Office furniture & background - same pixel-grid-via-canvas technique as
// the agent sprites, just smaller grids.
// ============================================================================

const DESK_CELL = 4;

function drawDesk(canvas, monitorColor) {
  canvas.width = 18 * DESK_CELL;
  canvas.height = 11 * DESK_CELL;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  const c = DESK_CELL;

  // Legs
  ctx.fillStyle = '#3a2817';
  ctx.fillRect(1 * c, 6 * c, 2 * c, 5 * c);
  ctx.fillRect(15 * c, 6 * c, 2 * c, 5 * c);

  // Desktop surface
  ctx.fillStyle = '#6b4a2f';
  ctx.fillRect(0, 5 * c, 18 * c, 2 * c);
  ctx.fillStyle = '#8a6440';
  ctx.fillRect(0, 5 * c, 18 * c, c);

  // Monitor
  ctx.fillStyle = '#1a1730';
  ctx.fillRect(7 * c, 0, 4 * c, 4 * c);
  ctx.fillStyle = monitorColor;
  ctx.fillRect(8 * c, 1 * c, 2 * c, 2 * c);
  ctx.fillStyle = '#1a1730';
  ctx.fillRect(8 * c, 4 * c, 2 * c, c);
}

function drawPapers(canvas) {
  canvas.width = 8 * 2;
  canvas.height = 8 * 2;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  const c = 2;
  ctx.fillStyle = '#d8d4f0';
  ctx.fillRect(0, 1 * c, 6 * c, 6 * c);
  ctx.fillStyle = '#f4f0ff';
  ctx.fillRect(1 * c, 0, 6 * c, 6 * c);
  ctx.fillStyle = '#9691bb';
  ctx.fillRect(2 * c, 2 * c, 4 * c, c);
  ctx.fillRect(2 * c, 3 * c, 4 * c, c);
  ctx.fillRect(2 * c, 4 * c, 3 * c, c);
}

function drawOfficeBackground(canvas) {
  const dpr = window.devicePixelRatio || 1;
  const w = canvas.clientWidth || 600;
  const h = canvas.clientHeight || 375;
  canvas.width = w * dpr;
  canvas.height = h * dpr;
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const skyH = h * 0.55;
  const wallH = h * 0.12;

  // Sky seen through the office windows.
  const sky = ctx.createLinearGradient(0, 0, 0, skyH);
  sky.addColorStop(0, '#1a1740');
  sky.addColorStop(1, '#2d2763');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, skyH);

  // Distant skyline silhouettes with a few lit windows - the "highrise" view.
  const buildings = [
    { x: 0.02, bw: 0.10, bh: 0.55 }, { x: 0.14, bw: 0.07, bh: 0.8 },
    { x: 0.23, bw: 0.09, bh: 0.4 }, { x: 0.35, bw: 0.08, bh: 0.65 },
    { x: 0.46, bw: 0.11, bh: 0.9 }, { x: 0.60, bw: 0.07, bh: 0.5 },
    { x: 0.70, bw: 0.09, bh: 0.72 }, { x: 0.82, bw: 0.08, bh: 0.45 },
    { x: 0.92, bw: 0.07, bh: 0.6 },
  ];
  ctx.fillStyle = '#120f28';
  buildings.forEach(b => {
    const bw = b.bw * w, bh = b.bh * skyH, bx = b.x * w, by = skyH - bh;
    ctx.fillRect(bx, by, bw, bh);
    ctx.fillStyle = '#e8c75c';
    for (let wy = by + 6; wy < skyH - 6; wy += 10) {
      for (let wx = bx + 4; wx < bx + bw - 4; wx += 8) {
        if ((wx + wy) % 3 === 0) ctx.fillRect(wx, wy, 3, 3);
      }
    }
    ctx.fillStyle = '#120f28';
  });

  // Office window mullions over the skyline.
  ctx.fillStyle = '#0d0b1a';
  for (let x = 0; x < w; x += w / 6) ctx.fillRect(x - 2, 0, 4, skyH);
  ctx.fillRect(0, skyH - 4, w, 4);

  // Wall band.
  ctx.fillStyle = '#241f42';
  ctx.fillRect(0, skyH, w, wallH);
  ctx.fillStyle = '#2d2755';
  ctx.fillRect(0, skyH, w, 3);

  // Floor.
  const floorY = skyH + wallH;
  ctx.fillStyle = '#15122a';
  ctx.fillRect(0, floorY, w, h - floorY);
  ctx.strokeStyle = 'rgba(255,255,255,0.04)';
  ctx.lineWidth = 1;
  for (let y = floorY + 14; y < h; y += 16) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  // A couple of potted plants for office life.
  function plant(px, py) {
    ctx.fillStyle = '#7a4a2f';
    ctx.fillRect(px, py, 14, 10);
    ctx.fillStyle = '#3d8a4f';
    ctx.fillRect(px - 2, py - 14, 18, 14);
    ctx.fillStyle = '#4fae63';
    ctx.fillRect(px + 2, py - 18, 10, 8);
  }
  plant(w * 0.02, h - 12);
  plant(w * 0.93, h - 12);
}

export { AGENTS, renderSprite, drawDesk, drawPapers, drawOfficeBackground };

// Seat and delivery positions from the framework's pinned office scene.
const seats = [[13,72], [37,72], [61,72], [85,42]];
export function mountOffice(scene, openFolder) {
  const background = document.createElement('canvas');
  background.className = 'office-skyline';
  background.setAttribute('aria-hidden','true');
  scene.append(background);
  const stations = AGENTS.map((agent, i) => {
    const [x,y] = seats[i];
    const sprite = document.createElement('canvas');
    renderSprite(sprite, agent);
    const desk = document.createElement('canvas');
    drawDesk(desk, agent.glow);
    sprite.className = 'office-agent';
    desk.className = 'office-station';
    for (const item of [sprite, desk]) {
      item.style.left = x + '%';
      item.style.top = y + '%';
      item.setAttribute('aria-hidden','true');
      scene.append(item);
    }
    const label = document.createElement('span');
    label.className = 'office-seat-label';
    label.textContent = agent.label;
    label.style.left = x + '%';
    label.style.top = y + '%';
    scene.append(label);
    return {sprite,desk,label};
  });
  const folder = document.createElement('button');
  folder.className = 'office-delivery';
  folder.type = 'button';
  folder.setAttribute('aria-label','Open delivery folder');
  folder.title = 'Open delivery folder';
  const paper = document.createElement('canvas');
  drawPapers(paper);
  folder.append(paper);
  scene.append(folder);
  folder.addEventListener('click',openFolder);
  const observer = new ResizeObserver(()=>drawOfficeBackground(background));
  observer.observe(scene);
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const bubble = document.createElement('span');
  bubble.className = 'agent-speech';
  bubble.setAttribute('aria-hidden','true');
  scene.append(bubble);
  let walk;
  let delivery;
  function cancelWalk() { walk?.cancel(); delivery?.cancel(); walk = null; delivery = null; }
  motion.addEventListener('change',cancelWalk);
  return {
    draw(event, animate) {
      cancelWalk();
      const who = AGENTS.indexOf(AGENT_BY_ROLE[event?.agent]);
      const completed = event?.type === 'task_complete';
      folder.hidden = !completed;
      bubble.hidden = who < 0;
      bubble.classList.toggle("manager", who === 3);
      if (who >= 0) {
        const [x,y] = seats[who];
        bubble.style.left = x+'%';
        bubble.style.top = y+'%';
        const symbol = event.input?.ticker || '';
        bubble.textContent = completed ? 'Task complete' : event.type === 'retry_started'
          ? 'Revising synthesis' : event.input?.query_type === 'news' ? 'Reading news · '+symbol
          : event.input?.query_type === 'fundamental' ? 'Checking metrics · '+symbol : 'Using tool';
      }
      stations.forEach(({sprite,label}, i) => {
        label.classList.toggle('selected',i === who);
        sprite.classList.toggle('selected',i === who);
        if (i !== who || !completed || i === 3 || motion.matches || !animate) return;
        const [x,y] = seats[i];
        const bounds = scene.getBoundingClientRect();
        const dx = (72-x)*bounds.width/100;
        const dy = (52-y)*bounds.height/100;
        const lift = -bounds.height*.06;
        walk = sprite.animate([
          {translate:'0 0', easing:'ease-out'},
          {translate:`0 ${lift}px`,offset:.13,easing:'ease-in-out'},
          {translate:`${dx}px ${dy+lift}px`,offset:.48},
          {translate:`${dx}px ${dy+lift}px`,offset:.63,easing:'ease-in-out'},
          {translate:'0 0'}
        ],{duration:1450});
        delivery = folder.animate([
          {opacity:0, scale:'.76', offset:0},
          {opacity:0, scale:'.76', offset:.40},
          {opacity:1, scale:'1.13', offset:.57},
          {opacity:1, scale:'1', offset:.72},
          {opacity:1, scale:'1'}
        ],{duration:1450,easing:'ease-out'});
      });
    },
    setLiveWork(event) {
      const role = AGENT_BY_ROLE[event?.agent];
      const synthesizing = event?.type === 'task_complete' && role?.key === 'news';
      const working = synthesizing ? 'portfolio' : event?.type === 'retry_started' ? 'portfolio'
        : event?.type === 'tool_call' ? role?.key : null;
      stations.forEach(({sprite,desk}, index) => {
        const active = Boolean(working && AGENTS[index].key === working);
        sprite.classList.toggle('working',active);
        desk.classList.toggle('working',active);
      });
      if (synthesizing) {
        bubble.hidden = false;
        bubble.style.left = seats[3][0] + '%';
        bubble.style.top = seats[3][1] + '%';
        bubble.classList.add('manager');
        bubble.textContent = 'Awaiting synthesis…';
      }
    },
    destroy() {
      cancelWalk();
      observer.disconnect();
      motion.removeEventListener('change',cancelWalk);
    }
  };
}
