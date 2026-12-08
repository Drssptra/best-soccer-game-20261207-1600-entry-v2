// Canvas renderer: broadcast stadium, animated crowd, weather, detailed
// players, and a dense HUD (score bug, xG, possession, momentum sparkline,
// event feed, player card, shot-power meter, radar, live stat strip).
import { DIFFICULTIES, GOAL_HALF, H, PITCH, TACTICS, TEAMS, W, WEATHERS } from './config.js';
import { PHASE_FREEKICK, PHASE_FULLTIME, PHASE_GOAL, PHASE_HALF } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const CX = PITCH.x + PITCH.w / 2;
const CY = PITCH.y + PITCH.h / 2;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
// Deterministic hash for crowd / stars / rain so frames are stable.
const hash = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  let scale = 1, ox = 0, oy = 0;
  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(window.innerWidth * dpr);
    canvas.height = Math.floor(window.innerHeight * dpr);
    scale = Math.min(canvas.width / W, canvas.height / H);
    ox = (canvas.width - W * scale) / 2;
    oy = (canvas.height - H * scale) / 2;
  }
  window.addEventListener('resize', resize);
  resize();
  function toLogical(clientX, clientY) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    return { x: (clientX * dpr - ox) / scale, y: (clientY * dpr - oy) / scale };
  }

  function rr(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  function panel(x, y, w, h, alpha = 0.82) {
    ctx.fillStyle = `rgba(4,12,24,${alpha})`;
    rr(x, y, w, h, 9); ctx.fill();
    ctx.strokeStyle = 'rgba(140,220,255,0.35)'; ctx.lineWidth = 1; ctx.stroke();
  }
  function txt(s, x, y, size = 14, color = '#eaf6ff', align = 'left', weight = 700) {
    ctx.font = `${weight} ${size}px system-ui, -apple-system, 'Segoe UI', sans-serif`;
    ctx.textAlign = align; ctx.textBaseline = 'middle';
    ctx.fillStyle = color; ctx.fillText(s, x, y);
  }
  function bar(x, y, w, h, frac, color, bg = 'rgba(255,255,255,0.16)') {
    ctx.fillStyle = bg; rr(x, y, w, h, h / 2); ctx.fill();
    if (frac > 0) { ctx.fillStyle = color; rr(x, y, Math.max(h, w * clamp(frac, 0, 1)), h, h / 2); ctx.fill(); }
  }

  // ---------- stadium ----------
  function drawStadium(state, time) {
    const sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, '#050b1c'); sky.addColorStop(0.45, '#0a1830'); sky.addColorStop(1, '#04140d');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
    // Stars (clear nights show more).
    const starN = state.weather === 1 ? 130 : 42;
    ctx.fillStyle = 'rgba(220,240,255,0.75)';
    for (let i = 0; i < starN; i++) {
      const x = hash(i) * W, y = hash(i + 500) * 52;
      ctx.globalAlpha = 0.25 + hash(i + 900) * 0.6;
      ctx.fillRect(x, y, 1.6, 1.6);
    }
    ctx.globalAlpha = 1;
    // Stands: tiered crowd top and bottom, bounce scales with crowdPulse.
    for (const [y0, rows] of [[56, 5], [578, 3]]) {
      ctx.fillStyle = '#0d1a30'; ctx.fillRect(0, y0 - 4, W, rows * 11 + 10);
      for (let r = 0; r < rows; r++) {
        for (let i = 0; i < 150; i++) {
          const n = r * 1000 + i + (y0 > 300 ? 7777 : 0);
          const x = 6 + i * 8.5 + hash(n) * 4;
          const bounce = Math.abs(Math.sin(time * (2.2 + state.crowdPulse * 3) + hash(n + 3) * 6.28))
            * (1 + state.crowdPulse * 3.2);
          const y = y0 + r * 11 - bounce;
          const c = hash(n + 9);
          ctx.fillStyle = c < 0.34 ? TEAMS[0].kit : c < 0.62 ? TEAMS[1].kit
            : c < 0.8 ? '#dfe9f5' : '#ffd94d';
          ctx.globalAlpha = 0.5 + hash(n + 21) * 0.5;
          ctx.beginPath(); ctx.arc(x, y, 2.5, 0, 6.29); ctx.fill();
          ctx.fillRect(x - 2.2, y + 2.4, 4.4, 4.6);
        }
      }
      ctx.globalAlpha = 1;
    }
    // Supporter banners.
    const banners = [
      ['VALE TILL I DIE', 150, '#0a6d94'], ['DERBY NIGHT', 500, '#123a6e'],
      ['EMBER CITY FC', 860, '#8f1626'],
    ];
    for (const [label, x, col] of banners) {
      ctx.fillStyle = col; rr(x - 78, 60, 156, 20, 4); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.stroke();
      txt(label, x, 70.5, 12.5, '#ffffff', 'center', 900);
    }
    // Floodlight towers + glow.
    for (const fx of [34, W - 34]) {
      const g = ctx.createRadialGradient(fx, 66, 4, fx, 66, 190);
      g.addColorStop(0, 'rgba(255,250,210,0.5)'); g.addColorStop(1, 'rgba(255,250,210,0)');
      ctx.fillStyle = g; ctx.fillRect(fx - 190, 0, 380, 300);
      ctx.fillStyle = '#26344d'; ctx.fillRect(fx - 3, 66, 6, 52);
      ctx.fillStyle = '#fff7cf';
      for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++)
        ctx.fillRect(fx - 17 + c * 9, 44 + r * 8, 6.5, 5.5);
      ctx.strokeStyle = '#42557a'; ctx.strokeRect(fx - 20, 41, 40, 27);
    }
    // Ad boards.
    const ads = ['MAKE.FUN', 'DERBY COLA', 'NEON AIR', 'EMBER ENERGY', 'TACTICS+', 'FLOODLIGHT FM'];
    const shift = Math.floor(time / 4) % ads.length;
    for (let i = 0; i < 6; i++) {
      const x = PITCH.x + i * (PITCH.w / 6);
      const label = ads[(i + shift) % ads.length];
      ctx.fillStyle = i % 2 ? '#0b2c4e' : '#101c38';
      ctx.fillRect(x + 2, PITCH.y - 17, PITCH.w / 6 - 4, 15);
      txt(label, x + PITCH.w / 12, PITCH.y - 9.5, 10.5, i % 2 ? '#7fe7ff' : '#ffd94d', 'center', 900);
    }
  }

  function drawPitch(state) {
    const { x, y, w, h } = PITCH;
    // Apron + stripes.
    ctx.fillStyle = '#0b4d26'; ctx.fillRect(x - 34, y - 6, w + 68, h + 12);
    for (let i = 0; i < 16; i++) {
      ctx.fillStyle = i % 2 ? '#12753a' : '#0f6833';
      ctx.fillRect(x + (w / 16) * i, y, w / 16, h);
    }
    // Mow checker sheen + worn centre.
    ctx.fillStyle = 'rgba(255,255,255,0.045)';
    for (let i = 0; i < 8; i++) for (let j = 0; j < 4; j++)
      if ((i + j) % 2 === 0) ctx.fillRect(x + i * w / 8, y + j * h / 4, w / 8, h / 4);
    const worn = ctx.createRadialGradient(CX, CY, 10, CX, CY, 190);
    worn.addColorStop(0, 'rgba(196,178,110,0.20)'); worn.addColorStop(1, 'rgba(196,178,110,0)');
    ctx.fillStyle = worn; ctx.fillRect(CX - 190, CY - 190, 380, 380);
    if (state.weather === 0 || state.weather === 3) { // wet sheen
      const sheen = ctx.createLinearGradient(x, y, x + w, y + h);
      sheen.addColorStop(0, 'rgba(160,220,255,0.10)');
      sheen.addColorStop(0.5, 'rgba(160,220,255,0)');
      sheen.addColorStop(1, 'rgba(160,220,255,0.09)');
      ctx.fillStyle = sheen; ctx.fillRect(x, y, w, h);
    }
    // Lines.
    ctx.strokeStyle = 'rgba(255,255,255,0.92)'; ctx.lineWidth = 2.4;
    ctx.strokeRect(x, y, w, h);
    ctx.beginPath(); ctx.moveTo(CX, y); ctx.lineTo(CX, y + h); ctx.stroke();
    ctx.beginPath(); ctx.arc(CX, CY, 74, 0, 6.29); ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(CX, CY, 3.4, 0, 6.29); ctx.fill();
    for (const side of [0, 1]) {
      const gx = side === 0 ? x : x + w;
      const d = side === 0 ? 1 : -1;
      ctx.strokeRect(side === 0 ? gx : gx - 158, CY - 132, 158, 264); // box
      ctx.strokeRect(side === 0 ? gx : gx - 62, CY - 66, 62, 132);   // six-yard
      ctx.beginPath(); ctx.arc(gx + d * 108, CY, 3.2, 0, 6.29); ctx.fill(); // spot
      ctx.beginPath();
      ctx.arc(gx + d * 108, CY, 74, d > 0 ? -0.93 : Math.PI - 0.93, d > 0 ? 0.93 : Math.PI + 0.93);
      ctx.stroke();
      // Goal + net.
      const netX = side === 0 ? gx - 30 : gx;
      ctx.fillStyle = 'rgba(230,245,255,0.16)';
      ctx.fillRect(netX, CY - GOAL_HALF, 30, GOAL_HALF * 2);
      ctx.strokeStyle = 'rgba(230,245,255,0.4)'; ctx.lineWidth = 1;
      for (let i = 0; i <= 5; i++) {
        ctx.beginPath(); ctx.moveTo(netX + i * 6, CY - GOAL_HALF);
        ctx.lineTo(netX + i * 6, CY + GOAL_HALF); ctx.stroke();
      }
      for (let i = 0; i <= 8; i++) {
        ctx.beginPath(); ctx.moveTo(netX, CY - GOAL_HALF + i * GOAL_HALF / 4);
        ctx.lineTo(netX + 30, CY - GOAL_HALF + i * GOAL_HALF / 4); ctx.stroke();
      }
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3.4;
      ctx.beginPath(); ctx.moveTo(gx, CY - GOAL_HALF); ctx.lineTo(gx, CY + GOAL_HALF); ctx.stroke();
      ctx.fillStyle = '#fff';
      for (const py of [CY - GOAL_HALF, CY + GOAL_HALF]) {
        ctx.beginPath(); ctx.arc(gx, py, 4.2, 0, 6.29); ctx.fill();
      }
      ctx.strokeStyle = 'rgba(255,255,255,0.92)'; ctx.lineWidth = 2.4;
    }
    // Corner arcs + flags.
    for (const [fx, fy, a0] of [[x, y, 0], [x + w, y, Math.PI / 2], [x + w, y + h, Math.PI], [x, y + h, Math.PI * 1.5]]) {
      ctx.beginPath(); ctx.arc(fx, fy, 13, a0, a0 + Math.PI / 2); ctx.stroke();
      ctx.strokeStyle = '#ffd94d'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(fx, fy); ctx.lineTo(fx, fy - 17); ctx.stroke();
      ctx.fillStyle = '#ff4757';
      ctx.beginPath(); ctx.moveTo(fx, fy - 17); ctx.lineTo(fx + 11, fy - 13); ctx.lineTo(fx, fy - 9); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.92)'; ctx.lineWidth = 2.4;
    }
    // Offside line for the team in possession.
    const owner = state.ball && state.ball.owner;
    if (owner && owner.slot > 0) {
      const defs = state.players.filter((p) => p.team !== owner.team && !p.sentOff)
        .map((p) => p.x).sort((a, b) => (state.dir[owner.team] > 0 ? b - a : a - b));
      const lineX = clamp(defs[1] ?? CX, x, x + w);
      ctx.strokeStyle = 'rgba(255,217,77,0.55)'; ctx.lineWidth = 1.6;
      ctx.setLineDash([7, 7]);
      ctx.beginPath(); ctx.moveTo(lineX, y); ctx.lineTo(lineX, y + h); ctx.stroke();
      ctx.setLineDash([]);
      txt('OFFSIDE LINE', lineX, y + 11, 9, 'rgba(255,217,77,0.85)', 'center', 800);
    }
  }

  function drawPlayer(state, p, time) {
    if (p.sentOff) return;
    const team = TEAMS[p.team];
    const jump = p.celebrate > 0 ? Math.abs(Math.sin(time * 7 + p.slot)) * 9 : 0;
    const speed = Math.hypot(p.vx, p.vy);
    const stride = Math.sin(p.runPhase) * clamp(speed / 26, 0, 8);
    const y = p.y - jump;
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.34)';
    ctx.beginPath(); ctx.ellipse(p.x + 4, p.y + 17, 13, 4.6, 0, 0, 6.29); ctx.fill();
    // Active / owner rings.
    if (p.team === 0 && p.slot === state.active) {
      ctx.strokeStyle = '#ffe74d'; ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.ellipse(p.x, p.y + 16, 17, 6.4, 0, 0, 6.29); ctx.stroke();
      ctx.fillStyle = '#ffe74d';
      ctx.beginPath();
      ctx.moveTo(p.x - 6, y - 38); ctx.lineTo(p.x + 6, y - 38); ctx.lineTo(p.x, y - 29);
      ctx.fill();
    } else if (state.ball.owner === p) {
      ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.ellipse(p.x, p.y + 16, 15, 5.6, 0, 0, 6.29); ctx.stroke();
    }
    ctx.save();
    ctx.translate(p.x, y);
    if (p.lunge > 0) ctx.rotate(clamp(Math.cos(p.face), -1, 1) * 0.34);
    if (p.dive > 0) ctx.rotate((p.y < CY ? -1 : 1) * 0.85);
    const flip = Math.cos(p.face) < 0 ? -1 : 1;
    ctx.scale(flip, 1);
    // Legs + boots.
    ctx.strokeStyle = team.skin[p.slot % 4]; ctx.lineWidth = 4.6; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-3, 6); ctx.lineTo(-3 + stride, 16); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(3, 6); ctx.lineTo(3 - stride, 16); ctx.stroke();
    ctx.fillStyle = '#10131c';
    ctx.fillRect(-6 + stride, 15, 7, 3.4); ctx.fillRect(0 - stride, 15, 7, 3.4);
    // Shorts.
    ctx.fillStyle = team.shorts; rr(-7.5, 1, 15, 8, 2.5); ctx.fill();
    // Torso with sash/stripe.
    const grad = ctx.createLinearGradient(0, -15, 0, 3);
    grad.addColorStop(0, team.kit); grad.addColorStop(1, team.kitDark);
    ctx.fillStyle = grad; rr(-8.5, -15, 17, 18, 4.5); ctx.fill();
    ctx.save(); rr(-8.5, -15, 17, 18, 4.5); ctx.clip();
    ctx.fillStyle = team.trim;
    if (p.team === 0) { ctx.save(); ctx.rotate(0.62); ctx.fillRect(-14, -4, 28, 4.6); ctx.restore(); }
    else { ctx.fillRect(-2.4, -15, 4.8, 18); }
    ctx.restore();
    ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 1; rr(-8.5, -15, 17, 18, 4.5); ctx.stroke();
    // Arms (up when celebrating, gloves for keepers).
    ctx.strokeStyle = team.skin[p.slot % 4]; ctx.lineWidth = 4;
    const armY = p.celebrate > 0 ? -24 : -2 + stride * 0.4;
    ctx.beginPath(); ctx.moveTo(-8, -11); ctx.lineTo(-13, armY); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(8, -11); ctx.lineTo(13, p.celebrate > 0 ? -24 : -2 - stride * 0.4); ctx.stroke();
    if (p.slot === 0) {
      ctx.fillStyle = '#ffd94d';
      ctx.beginPath(); ctx.arc(-13, armY, 3.6, 0, 6.29); ctx.fill();
      ctx.beginPath(); ctx.arc(13, p.celebrate > 0 ? -24 : -2 - stride * 0.4, 3.6, 0, 6.29); ctx.fill();
    }
    // Head + hair.
    ctx.fillStyle = team.skin[p.slot % 4];
    ctx.beginPath(); ctx.arc(0, -21, 6.6, 0, 6.29); ctx.fill();
    ctx.fillStyle = ['#1c1410', '#4a2c14', '#0d0d12', '#6e4a1f'][p.slot % 4];
    ctx.beginPath(); ctx.arc(-0.6, -23.4, 6.2, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
    // Number.
    txt(String(p.num), 0, -6, 9.5, '#ffffff', 'center', 900);
    ctx.restore();
    // Card dot + nameplate for owner/active.
    if (p.yellow > 0) { ctx.fillStyle = '#ffd94d'; ctx.fillRect(p.x + 10, y - 30, 6, 8.5); }
    if (state.ball.owner === p || (p.team === 0 && p.slot === state.active)) {
      const label = `${p.name.split(' ').pop()} #${p.num}`;
      ctx.font = '800 10.5px system-ui, sans-serif';
      const wdt = ctx.measureText(label).width + 12;
      ctx.fillStyle = 'rgba(3,10,20,0.78)';
      rr(p.x - wdt / 2, y - 50, wdt, 15, 7); ctx.fill();
      txt(label, p.x, y - 42.5, 10.5, p.team === 0 ? '#8ff1ff' : '#ffb3ba', 'center', 800);
    }
  }

  function drawBall(state, time) {
    const b = state.ball;
    if (!b) return;
    for (let i = b.trail.length - 1; i >= 0; i--) {
      const t = b.trail[i];
      ctx.fillStyle = `rgba(255,255,255,${0.16 * (1 - i / b.trail.length)})`;
      ctx.beginPath(); ctx.arc(t.x, t.y - t.z * 0.55, 5.5 - i * 0.28, 0, 6.29); ctx.fill();
    }
    ctx.fillStyle = 'rgba(0,0,0,0.36)';
    ctx.beginPath(); ctx.ellipse(b.x + 3 + b.z * 0.1, b.y + 7, 7 - Math.min(3, b.z / 26), 2.8, 0, 0, 6.29); ctx.fill();
    const by = b.y - b.z * 0.55;
    const r = 7 + b.z / 30;
    const g = ctx.createRadialGradient(b.x - 2.4, by - 2.6, 1, b.x, by, r);
    g.addColorStop(0, '#ffffff'); g.addColorStop(1, '#b9c6d4');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(b.x, by, r, 0, 6.29); ctx.fill();
    ctx.strokeStyle = 'rgba(20,30,45,0.55)'; ctx.lineWidth = 1; ctx.stroke();
    ctx.fillStyle = '#16233a';
    for (let i = 0; i < 5; i++) {
      const a = time * 3.2 + i * (Math.PI * 2 / 5) + b.x * 0.02;
      ctx.beginPath();
      ctx.arc(b.x + Math.cos(a) * r * 0.55, by + Math.sin(a) * r * 0.55, r * 0.2, 0, 6.29);
      ctx.fill();
    }
    if (b.target && !b.owner) {
      ctx.strokeStyle = TEAMS[b.target.team].kit; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(b.target.x, b.target.y + 16, 15, 5.6, 0, 0, 6.29); ctx.stroke();
    }
  }

  function drawWeather(state, time) {
    if (state.weather === 0 || state.weather === 3) {
      ctx.strokeStyle = state.weather === 0 ? 'rgba(170,220,255,0.4)' : 'rgba(255,255,255,0.75)';
      ctx.lineWidth = state.weather === 0 ? 1.2 : 2;
      ctx.beginPath();
      for (let i = 0; i < 150; i++) {
        const speed = state.weather === 0 ? 620 : 260;
        const x = (hash(i) * (W + 120) + time * 130) % (W + 120) - 60;
        const y = (hash(i + 400) * H + time * speed) % H;
        if (state.weather === 0) { ctx.moveTo(x, y); ctx.lineTo(x - 5, y + 15); }
        else { ctx.moveTo(x, y); ctx.lineTo(x + 1.5, y + 1.5); }
      }
      ctx.stroke();
    } else if (state.weather === 2) {
      for (let i = 0; i < 9; i++) {
        const x = ((hash(i + 77) * (W + 500) + time * 26) % (W + 500)) - 250;
        const y = 130 + hash(i + 31) * 430;
        const g = ctx.createRadialGradient(x, y, 8, x, y, 210);
        g.addColorStop(0, 'rgba(215,232,245,0.20)'); g.addColorStop(1, 'rgba(215,232,245,0)');
        ctx.fillStyle = g; ctx.fillRect(x - 210, y - 210, 420, 420);
      }
    }
  }

  // ---------- HUD ----------
  function clockLabel(state) {
    const m = Math.floor(state.clock);
    const base = state.half === 1 ? Math.min(m, 45) : Math.min(m, 90);
    const extra = m - base;
    return `${base}'${extra > 0 ? `+${extra}` : ''}`;
  }
  function drawHud(state, opts) {
    const s = state.stats;
    // Top bar.
    panel(10, 8, 1260, 44, 0.88);
    ctx.fillStyle = TEAMS[0].kit; rr(18, 15, 12, 30, 3); ctx.fill();
    txt('VALE', 38, 30, 19, '#8ff1ff', 'left', 900);
    txt(`${state.score[0]} – ${state.score[1]}`, 128, 30, 25, '#ffffff', 'center', 900);
    txt('EMBER', 172, 30, 19, '#ffb3ba', 'left', 900);
    ctx.fillStyle = TEAMS[1].kit; rr(248, 15, 12, 30, 3); ctx.fill();
    txt(clockLabel(state), 300, 24, 19, '#ffd94d', 'center', 900);
    txt(state.phase === PHASE_HALF ? 'HALF-TIME' : state.half === 1 ? '1ST HALF' : '2ND HALF',
      300, 42, 9.5, '#9fc4e0', 'center', 800);
    txt(`xG ${s.xg[0].toFixed(2)} – ${s.xg[1].toFixed(2)}`, 420, 22, 15, '#eaf6ff', 'center', 900);
    txt(`SHOTS ${s.shots[0]} (${s.onTarget[0]}) · ${s.shots[1]} (${s.onTarget[1]})`,
      420, 40, 10.5, '#9fc4e0', 'center', 700);
    // Possession bar.
    const possTot = s.possession[0] + s.possession[1] || 1;
    const poss = s.possession[0] / possTot;
    txt(`POSS ${Math.round(poss * 100)}%`, 548, 22, 12, '#8ff1ff', 'center', 900);
    bar(496, 34, 104, 8, poss, TEAMS[0].kit, TEAMS[1].kit);
    txt(`${Math.round((1 - poss) * 100)}%`, 622, 22, 12, '#ffb3ba', 'center', 900);
    // Momentum sparkline.
    txt('MOMENTUM', 716, 18, 9.5, '#9fc4e0', 'center', 800);
    ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(652, 38); ctx.lineTo(780, 38); ctx.stroke();
    if (state.momentumHist.length > 1) {
      ctx.strokeStyle = '#ffd94d'; ctx.lineWidth = 2; ctx.beginPath();
      state.momentumHist.forEach((m, i) => {
        const x = 652 + (i / 89) * 128, y = 38 - m * 13;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      });
      ctx.stroke();
    }
    txt(`${state.formation[0]} · ${TACTICS[state.tactic[0]]}`, 902, 22, 13.5, '#eaf6ff', 'center', 900);
    txt(`${WEATHERS[state.weather]} · ${DIFFICULTIES[state.difficulty].name} · subs ${state.subsUsed[0]}/3`,
      902, 40, 10.5, '#9fc4e0', 'center', 700);
    txt(opts.muted ? 'MUTED (M)' : 'SOUND ON (M)', 1186, 22, 11, '#9fc4e0', 'center', 800);
    txt(state.dir[0] > 0 ? 'VALE ATTACK >>' : '<< VALE ATTACK', 1186, 40, 11.5, '#8ff1ff', 'center', 900);

    // Event feed (right, over the stand edge).
    if (state.feed.length) {
      panel(1006, 58, 264, 22 + state.feed.slice(0, 4).length * 17, 0.72);
      txt('MATCH FEED', 1018, 70, 10, '#ffd94d', 'left', 900);
      state.feed.slice(0, 4).forEach((f, i) => {
        ctx.fillStyle = TEAMS[f.team].kit;
        ctx.beginPath(); ctx.arc(1024, 88 + i * 17, 3.4, 0, 6.29); ctx.fill();
        txt(`${f.min}' ${f.text}`, 1034, 88 + i * 17, 10.5, '#dcefff', 'left', 600);
      });
    }

    // Bottom deck.
    panel(10, 618, 1260, 94, 0.9);
    const p = state.players[state.active];
    if (p) {
      txt(`${p.name}  #${p.num} ${p.role}`, 24, 638, 16.5, '#ffffff', 'left', 900);
      txt(`RTG ${p.rating.toFixed(1)} · PAC ${p.pace} SHO ${p.shoot} PAS ${p.pass} TKL ${p.tackle}`
        + (p.goals ? ` · GOALS x${p.goals}` : '') + (p.assists ? ` · A x${p.assists}` : ''),
        24, 658, 11.5, '#9fc4e0', 'left', 700);
      txt('STAMINA', 24, 678, 9.5, '#9fc4e0', 'left', 800);
      bar(82, 673, 150, 9, p.stamina / 100, p.stamina > 35 ? '#3ddc84' : '#ff9f43');
      txt('SKILL (I)', 24, 698, 9.5, '#9fc4e0', 'left', 800);
      bar(82, 693, 150, 9, 1 - p.skillCd / 3, p.skillCd <= 0 ? '#ffe74d' : '#8a7a2a');
      if (p.skillCd <= 0) txt('READY', 240, 698, 10, '#ffe74d', 'left', 900);
    }
    // Shot power with sweet spot.
    txt('SHOT POWER — hold SPACE, release in the green', 300, 634, 10.5, '#9fc4e0', 'left', 800);
    ctx.fillStyle = 'rgba(255,255,255,0.14)'; rr(300, 644, 250, 16, 8); ctx.fill();
    ctx.fillStyle = 'rgba(61,220,132,0.55)'; ctx.fillRect(300 + 250 * 0.55, 644, 250 * 0.3, 16);
    ctx.fillStyle = 'rgba(255,71,87,0.6)'; ctx.fillRect(300 + 250 * 0.86, 644, 250 * 0.14, 16);
    if (state.power > 0) {
      ctx.fillStyle = state.power > 0.86 ? '#ff4757' : '#ffe74d';
      rr(300, 644, Math.max(10, 250 * state.power), 16, 8); ctx.fill();
    }
    txt('F formation · G tactic · B sub · E press · V weather', 300, 678, 11.5, '#dcefff', 'left', 700);
    txt(state.callPress > 0 ? '⚡ TEAM PRESSING!' : `Opp: ${state.formation[1]} · ${TACTICS[state.tactic[1]]}`,
      300, 698, 11.5, state.callPress > 0 ? '#ffe74d' : '#9fc4e0', 'left', 800);
    // Live stat strip.
    const passPct = (t) => s.passes[t] ? Math.round(s.passOk[t] / s.passes[t] * 100) : 100;
    const rows = [
      ['PASS', `${s.passes[0]} · ${passPct(0)}%`, `${s.passes[1]} · ${passPct(1)}%`],
      ['TACKLES', s.tackles[0], s.tackles[1]],
      ['FOULS / CARDS', `${s.fouls[0]} / ${s.yellows[0]}Y${s.reds[0] ? s.reds[0] + 'R' : ''}`,
        `${s.fouls[1]} / ${s.yellows[1]}Y${s.reds[1] ? s.reds[1] + 'R' : ''}`],
      ['CORNERS · SAVES', `${s.corners[0]} · ${s.saves[0]}`, `${s.corners[1]} · ${s.saves[1]}`],
    ];
    rows.forEach(([label, a, b], i) => {
      const y = 636 + i * 19;
      txt(String(a), 640, y, 12, '#8ff1ff', 'right', 900);
      txt(label, 716, y, 9.5, '#9fc4e0', 'center', 800);
      txt(String(b), 792, y, 12, '#ffb3ba', 'left', 900);
    });
    // Radar minimap.
    const rx = 846, ry = 628, rw = 240, rh = 74;
    ctx.fillStyle = '#0a3d22'; rr(rx, ry, rw, rh, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 1.2;
    ctx.strokeRect(rx + 6, ry + 6, rw - 12, rh - 12);
    ctx.beginPath(); ctx.moveTo(rx + rw / 2, ry + 6); ctx.lineTo(rx + rw / 2, ry + rh - 6); ctx.stroke();
    ctx.beginPath(); ctx.arc(rx + rw / 2, ry + rh / 2, 13, 0, 6.29); ctx.stroke();
    for (const pl of state.players) {
      if (pl.sentOff) continue;
      const mx = rx + 6 + ((pl.x - PITCH.x) / PITCH.w) * (rw - 12);
      const my = ry + 6 + ((pl.y - PITCH.y) / PITCH.h) * (rh - 12);
      ctx.fillStyle = TEAMS[pl.team].kit;
      ctx.beginPath(); ctx.arc(mx, my, pl.slot === state.active && pl.team === 0 ? 4 : 3, 0, 6.29); ctx.fill();
      if (pl.slot === state.active && pl.team === 0) {
        ctx.strokeStyle = '#ffe74d'; ctx.lineWidth = 1.6; ctx.stroke();
      }
    }
    if (state.ball) {
      const mx = rx + 6 + ((state.ball.x - PITCH.x) / PITCH.w) * (rw - 12);
      const my = ry + 6 + ((state.ball.y - PITCH.y) / PITCH.h) * (rh - 12);
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(mx, my, 3.2, 0, 6.29); ctx.fill();
      ctx.strokeStyle = '#16233a'; ctx.stroke();
    }
    txt('RADAR', rx + rw - 6, ry + 12, 9, 'rgba(255,255,255,0.75)', 'right', 800);
    // Controls reminder.
    txt('WASD move · SHIFT sprint', 1100, 640, 11, '#dcefff', 'left', 700);
    txt('J pass · K through · U cross · I skill', 1100, 659, 11, '#dcefff', 'left', 700);
    txt('SPACE shoot · L tackle · Q switch', 1100, 678, 11, '#dcefff', 'left', 700);
    txt('P pause · R restart · H help', 1100, 697, 11, '#9fc4e0', 'left', 700);
    // Commentary ticker.
    if (state.commentaryTimer > 0) {
      panel(300, 586, 680, 26, 0.78);
      txt(`» ${state.commentary}`, CX, 599, 14, '#ffeec2', 'center', 800);
    }
    if (state.phase === PHASE_FREEKICK && state.freeKick && state.freeKick.team === 0) {
      txt(state.freeKick.penalty ? 'PENALTY — aim with mouse, hold SPACE, release in the green!'
        : 'FREE KICK — J pass · U cross · hold SPACE to shoot over the wall',
        CX, 566, 14.5, '#ffe74d', 'center', 900);
    }
  }

  function drawBanner(state) {
    if (!state.banner) return;
    const b = state.banner;
    const fade = clamp(Math.min(b.timer / 0.4, (b.max - b.timer) / 0.25 + 0.2), 0, 1);
    ctx.globalAlpha = fade;
    panel(CX - 360, 196, 720, 92, 0.86);
    ctx.fillStyle = '#ffd94d'; ctx.fillRect(CX - 360, 196, 720, 5);
    txt(b.title, CX, 232, 37, '#ffffff', 'center', 900);
    txt(b.sub, CX, 266, 15.5, '#bfe6ff', 'center', 700);
    ctx.globalAlpha = 1;
  }

  function drawAim(state, opts) {
    if (!opts.mouse || !state.ball || !state.ball.owner || state.ball.owner.team !== 0) return;
    const o = state.ball.owner;
    ctx.strokeStyle = state.charging ? 'rgba(255,231,77,0.9)' : 'rgba(255,255,255,0.35)';
    ctx.lineWidth = state.charging ? 2.6 : 1.4;
    ctx.setLineDash([6, 7]);
    ctx.beginPath(); ctx.moveTo(o.x, o.y);
    ctx.lineTo(opts.mouse.x, opts.mouse.y); ctx.stroke();
    ctx.setLineDash([]);
    ctx.strokeStyle = '#ffe74d'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(opts.mouse.x, opts.mouse.y, 10, 0, 6.29); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(opts.mouse.x - 15, opts.mouse.y); ctx.lineTo(opts.mouse.x - 5, opts.mouse.y);
    ctx.moveTo(opts.mouse.x + 5, opts.mouse.y); ctx.lineTo(opts.mouse.x + 15, opts.mouse.y);
    ctx.moveTo(opts.mouse.x, opts.mouse.y - 15); ctx.lineTo(opts.mouse.x, opts.mouse.y - 5);
    ctx.moveTo(opts.mouse.x, opts.mouse.y + 5); ctx.lineTo(opts.mouse.x, opts.mouse.y + 15);
    ctx.stroke();
  }

  // ---------- screens ----------
  function lineupColumn(state, team, x, y) {
    txt(`${TEAMS[team].name.toUpperCase()} · ${state.formation[team]}`,
      x, y, 16, TEAMS[team].kit, 'left', 900);
    state.players.filter((p) => p.team === team).forEach((p, i) => {
      const yy = y + 26 + i * 21;
      ctx.fillStyle = TEAMS[team].kit; rr(x, yy - 8, 26, 16, 4); ctx.fill();
      txt(String(p.num), x + 13, yy, 11, '#fff', 'center', 900);
      txt(`${p.name}`, x + 34, yy, 13, '#eaf6ff', 'left', 700);
      txt(p.role, x + 176, yy, 11.5, '#9fc4e0', 'left', 800);
      txt(`${Math.round((p.pace + p.shoot + p.pass + p.tackle) / 4)}`, x + 216, yy, 12, '#ffd94d', 'right', 900);
    });
    txt(`Bench: ${state.bench[team].map((s) => s.name.split(' ').pop()).join(' · ')}`,
      x, y + 26 + 11 * 21 + 6, 10.5, '#9fc4e0', 'left', 600);
  }
  function drawTitle(state, opts) {
    ctx.fillStyle = 'rgba(2,6,16,0.62)'; ctx.fillRect(0, 0, W, H);
    panel(120, 36, 1040, 648, 0.94);
    txt('FLOODLIGHT DERBY II', CX, 82, 46, '#ffffff', 'center', 900);
    txt('TACTICS NIGHT — manage the shape, play the moments', CX, 118, 16, '#ffd94d', 'center', 800);
    txt('Two halves · sides swap · formations, pressing, skill moves, crosses, fouls, cards, offside, subs, xG',
      CX, 142, 13, '#9fc4e0', 'center', 700);
    lineupColumn(state, 0, 196, 178);
    lineupColumn(state, 1, 700, 178);
    txt('VS', CX, 300, 30, '#ffd94d', 'center', 900);
    const controls = [
      'WASD/arrows move · SHIFT sprint · J/click pass · K through ball · U cross · I skill move',
      'Hold SPACE / right-mouse + aim with mouse to shoot (release in the green) · L tackle (SHIFT+L slide)',
      'Q switch · E team press · F formation 4-3-3/4-4-2/3-5-2/5-3-2 · G tactic · B substitute · V weather',
      '1/2/3 difficulty · T match length (title) · P pause · R restart · M mute',
    ];
    controls.forEach((c, i) => txt(c, CX, 478 + i * 22, 13.5, '#dcefff', 'center', 700));
    const pulse = 0.72 + Math.sin(opts.time * 4) * 0.28;
    ctx.globalAlpha = pulse;
    txt('▶  PRESS ENTER OR CLICK FOR KICK-OFF', CX, 592, 21, '#ffe74d', 'center', 900);
    ctx.globalAlpha = 1;
    txt(`${DIFFICULTIES[state.difficulty].name} · ${Math.round(state.matchSeconds / 60)} real minutes = 90`
      + (opts.best ? ` · best result ${opts.best}` : ''),
      CX, 624, 13, '#9fc4e0', 'center', 700);
  }
  function drawPaused(state) {
    ctx.fillStyle = 'rgba(2,6,16,0.66)'; ctx.fillRect(0, 0, W, H);
    panel(290, 120, 700, 480, 0.95);
    txt('PAUSED — TEAM TALK', CX, 168, 34, '#ffffff', 'center', 900);
    txt(`VALE ${state.score[0]}–${state.score[1]} EMBER · ${clockLabel(state)} · xG ${state.stats.xg[0].toFixed(2)}–${state.stats.xg[1].toFixed(2)}`,
      CX, 204, 16, '#ffd94d', 'center', 800);
    const lines = [
      ['Move / sprint', 'WASD or arrows / SHIFT (stamina)'],
      ['Pass / through / cross', 'J or click / K / U — crosses invite a header'],
      ['Skill move', 'I — burst past a man, 3s cooldown'],
      ['Shoot', 'Hold SPACE, aim mouse, release in the green'],
      ['Tackle / slide', 'L / SHIFT+L — late ones risk cards & pens'],
      ['Switch / team press', 'Q / E'],
      ['Formation / tactic', 'F cycles shape / G Balanced·Press·Counter·Bus'],
      ['Substitute / weather', 'B fresh legs (3) / V rain·clear·fog·sleet'],
      ['Difficulty / length', '1·2·3 / T on title screen'],
    ];
    lines.forEach(([a, b], i) => {
      txt(a, 360, 248 + i * 30, 14, '#8ff1ff', 'left', 800);
      txt(b, 560, 248 + i * 30, 14, '#eaf6ff', 'left', 600);
    });
    txt('P / ENTER resume · R restart match', CX, 556, 16, '#ffe74d', 'center', 900);
  }
  function drawOver(state, opts) {
    const s = state.stats;
    ctx.fillStyle = 'rgba(2,6,16,0.6)'; ctx.fillRect(0, 0, W, H);
    panel(150, 44, 980, 632, 0.95);
    const result = state.score[0] > state.score[1] ? 'VALE TAKE THE DERBY!'
      : state.score[0] < state.score[1] ? 'EMBER STEAL IT' : 'HONOURS EVEN';
    txt('FULL TIME', CX, 88, 22, '#ffd94d', 'center', 900);
    txt(result, CX, 128, 40, '#ffffff', 'center', 900);
    txt(`NEON VALE  ${state.score[0]} – ${state.score[1]}  EMBER CITY`, CX, 168, 24, '#bfe6ff', 'center', 900);
    const possTot = s.possession[0] + s.possession[1] || 1;
    const passPct = (t) => s.passes[t] ? `${Math.round(s.passOk[t] / s.passes[t] * 100)}%` : '—';
    const rows = [
      ['xG', s.xg[0].toFixed(2), s.xg[1].toFixed(2)],
      ['Shots (on target)', `${s.shots[0]} (${s.onTarget[0]})`, `${s.shots[1]} (${s.onTarget[1]})`],
      ['Big chances', s.bigChances[0], s.bigChances[1]],
      ['Possession', `${Math.round(s.possession[0] / possTot * 100)}%`, `${Math.round(s.possession[1] / possTot * 100)}%`],
      ['Passes · accuracy', `${s.passes[0]} · ${passPct(0)}`, `${s.passes[1]} · ${passPct(1)}`],
      ['Crosses · skills', `${s.crosses[0]} · ${s.skills[0]}`, `${s.crosses[1]} · ${s.skills[1]}`],
      ['Tackles · fouls', `${s.tackles[0]} · ${s.fouls[0]}`, `${s.tackles[1]} · ${s.fouls[1]}`],
      ['Corners · saves', `${s.corners[0]} · ${s.saves[0]}`, `${s.corners[1]} · ${s.saves[1]}`],
      ['Cards', `${s.yellows[0]}Y ${s.reds[0]}R`, `${s.yellows[1]}Y ${s.reds[1]}R`],
      ['Offsides', s.offsides[0], s.offsides[1]],
    ];
    rows.forEach(([label, a, b], i) => {
      const y = 212 + i * 27;
      if (i % 2 === 0) { ctx.fillStyle = 'rgba(255,255,255,0.05)'; ctx.fillRect(210, y - 12, 460, 24); }
      txt(String(a), 330, y, 15, '#8ff1ff', 'right', 900);
      txt(label, 440, y, 13, '#9fc4e0', 'center', 800);
      txt(String(b), 550, y, 15, '#ffb3ba', 'left', 900);
    });
    // Shot map.
    const mx = 716, my = 200, mw = 356, mh = 240;
    txt('SHOT MAP — ● goal ○ attempt, size = xG', mx + mw / 2, my - 14, 12, '#ffd94d', 'center', 900);
    ctx.fillStyle = '#0a3d22'; rr(mx, my, mw, mh, 8); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = 1.4;
    ctx.strokeRect(mx + 8, my + 8, mw - 16, mh - 16);
    ctx.beginPath(); ctx.moveTo(mx + mw / 2, my + 8); ctx.lineTo(mx + mw / 2, my + mh - 8); ctx.stroke();
    ctx.beginPath(); ctx.arc(mx + mw / 2, my + mh / 2, 30, 0, 6.29); ctx.stroke();
    ctx.strokeRect(mx + 8, my + mh / 2 - 52, 52, 104);
    ctx.strokeRect(mx + mw - 60, my + mh / 2 - 52, 52, 104);
    for (const sh of state.shotMap) {
      const sx = mx + 8 + ((sh.x - PITCH.x) / PITCH.w) * (mw - 16);
      const sy = my + 8 + ((sh.y - PITCH.y) / PITCH.h) * (mh - 16);
      const r = 4 + sh.xg * 11;
      ctx.fillStyle = sh.goal ? TEAMS[sh.team].kit : 'transparent';
      ctx.strokeStyle = TEAMS[sh.team].kit; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(sx, sy, r, 0, 6.29); ctx.fill(); ctx.stroke();
      if (sh.goal) txt('G', sx, sy, 10, '#fff', 'center', 900);
    }
    // Top ratings.
    txt('TOP RATINGS', mx + mw / 2, my + mh + 30, 12, '#ffd94d', 'center', 900);
    [...state.players].sort((a, b) => b.rating - a.rating).slice(0, 5).forEach((p, i) => {
      const y = my + mh + 54 + i * 23;
      ctx.fillStyle = TEAMS[p.team].kit;
      ctx.beginPath(); ctx.arc(mx + 34, y, 5, 0, 6.29); ctx.fill();
      txt(`${p.name} (${p.role})${p.goals ? ` GOALS x${p.goals}` : ''}${p.assists ? ` A x${p.assists}` : ''}`,
        mx + 48, y, 13, '#eaf6ff', 'left', 700);
      txt(p.rating.toFixed(1), mx + mw - 30, y, 14, '#ffd94d', 'right', 900);
    });
    if (opts.best) txt(`Best Vale result: ${opts.best}`, CX, 612, 13, '#9fc4e0', 'center', 700);
    txt('R / ENTER — REMATCH', CX, 644, 19, '#ffe74d', 'center', 900);
  }

  function draw(state, screen, opts = {}) {
    const time = opts.time || 0;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#02060f';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(scale, 0, 0, scale, ox, oy);
    drawStadium(state, time);
    drawPitch(state);
    if (screen === SCREEN_PLAY || screen === SCREEN_PAUSED) drawAim(state, opts);
    const sorted = [...state.players].sort((a, b) => a.y - b.y);
    for (const p of sorted) drawPlayer(state, p, time);
    drawBall(state, time);
    for (const pt of state.particles) {
      ctx.save();
      ctx.translate(pt.x, pt.y); ctx.rotate(pt.rot);
      ctx.globalAlpha = clamp(pt.life / pt.max, 0, 1);
      ctx.fillStyle = pt.color;
      ctx.fillRect(-pt.size / 2, -pt.size / 4, pt.size, pt.size / 2);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
    drawWeather(state, time);
    if (state.phase === PHASE_GOAL) {
      ctx.fillStyle = `rgba(255,231,120,${0.1 + state.crowdPulse * 0.08})`;
      ctx.fillRect(0, 0, W, H);
    }
    drawHud(state, opts);
    if (screen === SCREEN_TITLE) drawTitle(state, opts);
    else if (screen === SCREEN_PAUSED) drawPaused(state);
    else if (screen === SCREEN_OVER) drawOver(state, opts);
    else drawBanner(state);
  }

  return { draw, toLogical };
}
