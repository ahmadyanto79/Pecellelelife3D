/* ============================================================
   PECEL LELE LIFE SIMULATOR — 2.5D Isometric Cozy Life Sim
   Android WebView + Desktop Compatible (Zero External Assets)
   ============================================================ */

(() => {
  'use strict';

  const SAVE_KEY = 'pecel_lele_life_sim_v1';

  /* ---------------- PROCEDURAL WEB AUDIO SFX ---------------- */
  const SFX = (() => {
    let ctx = null;
    let enabled = true;

    function ensure() {
      if (!enabled) return null;
      if (!ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) ctx = new AudioCtx();
      }
      if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
      return ctx;
    }

    function tone(freq, dur, type = 'sine', vol = 0.08, slide = null) {
      const c = ensure();
      if (!c) return;
      const now = c.currentTime;
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (slide) osc.frequency.exponentialRampToValueAtTime(slide, now + dur);
      gain.gain.setValueAtTime(vol, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
      osc.connect(gain);
      gain.connect(c.destination);
      osc.start(now);
      osc.stop(now + dur);
    }

    function noise(dur = 0.14, vol = 0.06) {
      const c = ensure();
      if (!c) return;
      const bufferSize = Math.floor(c.sampleRate * dur);
      const buffer = c.createBuffer(1, bufferSize, c.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;
      const src = c.createBufferSource();
      src.buffer = buffer;
      const filter = c.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 1800;
      const gain = c.createGain();
      gain.gain.setValueAtTime(vol, c.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, c.currentTime + dur);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(c.destination);
      src.start();
    }

    return {
      get enabled() { return enabled; },
      setEnabled(v) { enabled = !!v; },
      click() { tone(520, 0.06, 'triangle', 0.07, 680); },
      coin() {
        tone(880, 0.09, 'sine', 0.09, 1320);
        setTimeout(() => tone(1320, 0.14, 'sine', 0.08, 1760), 75);
      },
      sizzle() { noise(0.18, 0.08); tone(220, 0.08, 'sawtooth', 0.03, 180); },
      ulek() { tone(160, 0.09, 'triangle', 0.11, 75); noise(0.05, 0.04); },
      notif() {
        tone(660, 0.08, 'sine', 0.08);
        setTimeout(() => tone(880, 0.12, 'sine', 0.08), 90);
      },
      levelUp() {
        [523, 659, 784, 1046].forEach((f, i) => {
          setTimeout(() => tone(f, 0.15, 'triangle', 0.09), i * 85);
        });
      },
      warn() { tone(260, 0.14, 'sawtooth', 0.06, 180); }
    };
  })();

  function vibrate(ms) {
    if (window.AndroidBridge && window.AndroidBridge.vibrate) {
      try { window.AndroidBridge.vibrate(ms); } catch (_) {}
    }
  }

  /* ---------------- GAME DATA DEFINITIONS ---------------- */
  const DAYS_ID = ['Kamis', 'Jumat', 'Sabtu', 'Minggu', 'Senin', 'Selasa', 'Rabu'];

  const MENU_ITEMS = [
    { id: 'lele', name: 'Pecel Lele + Nasi', emoji: '🐟', defaultPrice: 18000, minP: 14000, maxP: 26000, req: { lele: 1, sambal: 1, nasi: 1 } },
    { id: 'ayam', name: 'Pecel Ayam + Nasi', emoji: '🍗', defaultPrice: 22000, minP: 17000, maxP: 32000, req: { ayam: 1, sambal: 1, nasi: 1 } },
    { id: 'bebek', name: 'Bebek Goreng Sambal', emoji: '🦆', defaultPrice: 28000, minP: 22000, maxP: 40000, req: { bebek: 1, sambal: 1, nasi: 1 } },
    { id: 'tahuTempe', name: 'Tahu Tempe + Kol Goreng', emoji: '🧈', defaultPrice: 12000, minP: 8000, maxP: 18000, req: { tahuTempe: 1, sambal: 1 } },
    { id: 'esteh', name: 'Es Teh Manis Jumbo', emoji: '🧋', defaultPrice: 5000, minP: 3000, maxP: 9000, req: { esteh: 1 } }
  ];

  const SHOP_STOCK = [
    { id: 'lele', name: 'Lele Segar (5 ekor)', emoji: '🐟', qty: 5, price: 30000, desc: 'Bahan utama Pecel Lele garing' },
    { id: 'ayam', name: 'Ayam Potong (5 ptg)', emoji: '🍗', qty: 5, price: 42000, desc: 'Ungkep bumbu kuning siap goreng' },
    { id: 'bebek', name: 'Bebek Muda (4 ptg)', emoji: '🦆', qty: 4, price: 52000, desc: 'Menu favorit beromzet tinggi' },
    { id: 'tahuTempe', name: 'Paket Tahu Tempe + Kol (6)', emoji: '🧈', qty: 6, price: 18000, desc: 'Pelengkap wajib pecel lele' },
    { id: 'sambal', name: 'Cabai, Tomat & Terasi (10)', emoji: '🌶️', qty: 10, price: 20000, desc: 'Kunci sambal Lamongan nampol!' },
    { id: 'nasi', name: 'Beras & Lalapan (10 porsi)', emoji: '🍚', qty: 10, price: 25000, desc: 'Nasi hangat + kemangi + timun' },
    { id: 'esteh', name: 'Teh Melati & Es Batu (10)', emoji: '🧋', qty: 10, price: 12000, desc: 'Pelepas dahaga pedasnya sambal' }
  ];

  const UPGRADES = [
    { id: 'wajan', name: 'Wajan Ganda Turbo', emoji: '🍳', price: 120000, desc: 'Goreng lauk 2x lebih cepat saat melayani pembeli.' },
    { id: 'cobek', name: 'Cobek Batu Jumbo', emoji: '🪨', price: 95000, desc: 'Sambal makin mantap! Harga jual & tip +20%.' },
    { id: 'spanduk', name: 'Spanduk Neon Box Lamongan', emoji: '✨', price: 160000, desc: 'Tenda makin menyala di malam hari! Pembeli +45%.' },
    { id: 'lesehan', name: 'Tikar & Meja Lesehan Extra', emoji: '🪑', price: 180000, desc: 'Tambah kapasitas dari 3 jadi 5 pembeli sekaligus.' },
    { id: 'kipas', name: 'Kipas Angin & Lampu Hias', emoji: '💡', price: 140000, desc: 'Pembeli betah! Kesabaran & Reputasi naik lebih cepat.' }
  ];

  const PROMOS = [
    { id: 'brosur', name: 'Sebar Brosur RT 05', price: 25000, mult: 1.5, durationMin: 180, desc: 'Ramai pembeli selama 3 jam!' },
    { id: 'estehGratis', name: 'Promo Sambal Nampol', price: 45000, mult: 1.9, durationMin: 240, desc: 'Antrean membludak + reputasi naik!' },
    { id: 'selebgram', name: 'Endorse Food Vlogger Kampung', price: 90000, mult: 2.5, durationMin: 360, desc: 'Viral sekecamatan! Pembeli super ramai.' }
  ];

  const CUSTOMER_NAMES = [
    { name: 'Mas Budi', avatar: '👨🏽', shirt: '#3b82f6' },
    { name: 'Mba Rina', avatar: '👩🏽', shirt: '#ec4899' },
    { name: 'Pak RT Slamet', avatar: '👴🏽', shirt: '#059669' },
    { name: 'Kang Dedi', avatar: '🧑🏽', shirt: '#f59e0b' },
    { name: 'Teh Siti', avatar: '🧕🏽', shirt: '#8b5cf6' },
    { name: 'Bang Ojol Arif', avatar: '🧑🏽‍✈️', shirt: '#16a34a' },
    { name: 'Bu Warung Tini', avatar: '👩🏽‍🦱', shirt: '#ef4444' }
  ];

  function createDefaultState() {
    return {
      day: 1,
      dayOfMonth: 16,
      monthName: 'Jan',
      timeMin: 5 * 60 + 15, // 05.15
      money: 150000,
      danaPlus: 0,
      energy: 100,
      reputation: 3.0,
      level: 1,
      xp: 0,
      xpNext: 100,
      scene: 'home',
      player: { x: 4.2, y: 4.4, dir: 'se' },
      tentOpen: false,
      promoUntil: 0,
      promoMult: 1,
      totalServed: 0,
      sentHomeTotal: 0,
      mosqueHelped: false,
      stock: {
        lele: 6,
        ayam: 4,
        bebek: 2,
        tahuTempe: 5,
        sambal: 10,
        nasi: 10,
        esteh: 8
      },
      prices: {
        lele: 18000,
        ayam: 22000,
        bebek: 28000,
        tahuTempe: 12000,
        esteh: 5000
      },
      upgrades: {
        wajan: false,
        cobek: false,
        spanduk: false,
        lesehan: false,
        kipas: false
      },
      ledger: [
        { day: 1, label: 'Modal Awal Lapak Pecel Lele', amount: 150000 }
      ],
      sideJobsDoneToday: {},
      missionsClaimed: {},
      chats: [
        { id: 1, sender: 'GRUP WARGA RT 05 - KANG HASAN', time: '05.00', msg: 'Assalamualaikum warga! Mas Joko hari ini buka Tenda Pecel Lele ya? Sambal terasinya kangenin banget!', unread: true },
        { id: 2, sender: 'EMAK DI KAMPUNG', time: '05.05', msg: 'Le, jaga kesehatan ya. Jangan lupa makan & tidur cukup kalau capek jualan. Kalau ada rezeki, kirim lewat DANA+ ya.', unread: true },
        { id: 3, sender: 'AGEN LELE PAK BAMBANG', time: '05.10', msg: 'Ready lele segar, ayam ungkep, cabai rawit merah! Order langsung dari aplikasi Belanja di HP Mas Joko.', unread: false }
      ],
      soundEnabled: true,
      introShown: false
    };
  }

  let state = createDefaultState();
  let mode = 'splash'; // splash | menu | playing
  let paused = false;
  let activePhoneApp = null;
  let activeCookCustomer = null;
  let cookState = { fry: 0, ulek: 0 };
  let dialogQueue = [];
  let lowEnergyWarned = false;

  // Live world entities
  let customers = [];
  let floatingTexts = [];
  let smokeParticles = [];
  let streetWalkers = [];
  let lastCustomerSpawn = 0;
  let lastSaveTs = Date.now();

  /* ---------------- SAVE / LOAD ---------------- */
  function saveGame() {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(state));
    } catch (_) {}
  }

  function loadGame() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return false;
      const parsed = JSON.parse(raw);
      state = Object.assign(createDefaultState(), parsed);
      state.stock = Object.assign(createDefaultState().stock, parsed.stock || {});
      state.prices = Object.assign(createDefaultState().prices, parsed.prices || {});
      state.upgrades = Object.assign(createDefaultState().upgrades, parsed.upgrades || {});
      SFX.setEnabled(state.soundEnabled !== false);
      return true;
    } catch (_) {
      return false;
    }
  }

  /* ---------------- HELPERS ---------------- */
  function rp(n) {
    const sign = n < 0 ? '-' : '';
    return sign + 'Rp' + Math.abs(Math.round(n)).toLocaleString('id-ID');
  }

  function formatTime(totalMin) {
    const m = Math.floor(totalMin) % (24 * 60);
    const hh = String(Math.floor(m / 60)).padStart(2, '0');
    const mm = String(m % 60).padStart(2, '0');
    return `${hh}.${mm}`;
  }

  function getDayName() {
    return DAYS_ID[(state.day - 1) % DAYS_ID.length];
  }

  function getSceneDisplayName(sc) {
    if (sc === 'home') return 'Rumah Mas Joko';
    if (sc === 'village') return 'Rumah Warga';
    return 'Lapak & Masjid';
  }

  function addLedger(label, amount) {
    state.ledger.unshift({ day: state.day, label, amount });
    if (state.ledger.length > 40) state.ledger.pop();
  }

  function addXp(amount) {
    state.xp += amount;
    while (state.xp >= state.xpNext) {
      state.xp -= state.xpNext;
      state.level += 1;
      state.xpNext = Math.round(state.xpNext * 1.45);
      SFX.levelUp();
      vibrate(60);
      showToast('🎉', `NAIK LEVEL LAPAK ${state.level}!`, 'Nama Pecel Lele Berkah makin terkenal sekampung!');
    }
  }

  function addChat(sender, msg) {
    state.chats.unshift({
      id: Date.now() + Math.random(),
      sender,
      time: formatTime(state.timeMin),
      msg,
      unread: true
    });
    if (state.chats.length > 25) state.chats.pop();
    SFX.notif();
    showToast('💬', sender, msg);
    updateHUD();
  }

  let toastTimer = null;
  function showToast(icon, title, msg, duration = 4200) {
    const el = document.getElementById('topToast');
    document.getElementById('toastIcon').textContent = icon;
    document.getElementById('toastTitle').textContent = title;
    document.getElementById('toastMsg').textContent = msg;
    el.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.add('hidden'), duration);
  }

  function queueDialog(lines) {
    dialogQueue = lines.slice();
    showNextDialog();
  }

  function showNextDialog() {
    const box = document.getElementById('dialogBox');
    if (dialogQueue.length === 0) {
      box.classList.add('hidden');
      paused = false;
      return;
    }
    paused = true;
    const item = dialogQueue.shift();
    document.getElementById('dialogAvatar').textContent = item.avatar || '👨🏽';
    document.getElementById('dialogSpeaker').textContent = item.speaker || 'Mas Joko';
    document.getElementById('dialogText').textContent = item.text;
    box.classList.remove('hidden');
  }

  function runTransition(title, sub, cb) {
    const screen = document.getElementById('transitionScreen');
    document.getElementById('transTitle').textContent = title;
    document.getElementById('transSub').textContent = sub;
    screen.classList.remove('hidden');
    paused = true;
    setTimeout(() => {
      if (cb) cb();
      setTimeout(() => {
        screen.classList.add('hidden');
        paused = false;
        updateHUD();
      }, 420);
    }, 520);
  }

  /* ---------------- MISSIONS & SIDE JOBS ---------------- */
  function getMissions() {
    return [
      {
        id: 'm_serve3',
        type: 'UTAMA',
        title: 'Buka Tenda & Layani 3 Pembeli',
        desc: `Ke Area Lapak, tekan Buka Tenda & layani pembeli (${Math.min(state.totalServed, 3)}/3)`,
        done: state.totalServed >= 3,
        rewardMoney: 50000,
        rewardXp: 45
      },
      {
        id: 'm_dana',
        type: 'SIDEQUEST',
        title: 'Tabung di DANA+ biar berbunga',
        desc: 'Buka HP → aplikasi DANA+, setor minimal Rp25.000',
        done: state.danaPlus >= 25000,
        rewardMoney: 25000,
        rewardXp: 30
      },
      {
        id: 'm_kirim',
        type: 'UTAMA',
        title: 'Kirim Rp100.000 untuk Emak',
        desc: `Buka HP → DANA+ → Kirim ke Kampung (${rp(Math.min(state.sentHomeTotal, 100000))}/Rp100.000)`,
        done: state.sentHomeTotal >= 100000,
        rewardMoney: 75000,
        rewardXp: 80
      },
      {
        id: 'm_masjid',
        type: 'SIDEQUEST',
        title: 'Bantu Kang Hasan di Masjid',
        desc: 'Datangi Masjid Al-Ikhlas di area Lapak & bantu bersihkan teras',
        done: state.mosqueHelped,
        rewardMoney: 35000,
        rewardXp: 40
      },
      {
        id: 'm_rep',
        type: 'UTAMA',
        title: 'Sambal Viral RT 05 (★ 3.8)',
        desc: `Naikkan reputasi lapak ke 3.8 bintang (Sekarang: ★ ${state.reputation.toFixed(1)})`,
        done: state.reputation >= 3.8,
        rewardMoney: 150000,
        rewardXp: 120
      }
    ];
  }

  function checkMissionRewards() {
    const list = getMissions();
    list.forEach(m => {
      if (m.done && !state.missionsClaimed[m.id]) {
        state.missionsClaimed[m.id] = true;
        state.money += m.rewardMoney;
        addLedger(`Hadiah Misi: ${m.title}`, m.rewardMoney);
        addXp(m.rewardXp);
        SFX.coin();
        showToast('🏆', `MISI SELESAI: ${m.title}`, `Dapat +${rp(m.rewardMoney)} & +${m.rewardXp} XP!`);
      }
    });
  }

  const SIDE_JOBS = [
    { id: 'sj_giska', title: 'Bantu Mba Giska packing kerupuk', loc: 'Rumah Warga', startH: 6, endH: 15, pay: 25000, energyCost: 18 },
    { id: 'sj_masjid', title: 'Cuci piring masjid bareng Haji Doni', loc: 'Masjid Al-Ikhlas', startH: 6, endH: 17, pay: 20000, energyCost: 14 },
    { id: 'sj_galon', title: 'Antar galon warga RT 05', loc: 'Rumah Warga', startH: 10, endH: 20, pay: 30000, energyCost: 22 }
  ];

  /* ---------------- CANVAS & ISOMETRIC ENGINE ---------------- */
  const canvas = document.getElementById('gameCanvas');
  const ctx = canvas.getContext('2d');
  let W = 1280, H = 720, DPR = 1;
  const TILE_W = 68;
  const TILE_H = 34;

  function resizeCanvas() {
    DPR = Math.min(window.devicePixelRatio || 1, 1.5);
    W = Math.max(320, window.innerWidth || 0);
    H = Math.max(240, window.innerHeight || 0);
    canvas.width = Math.floor(W * DPR);
    canvas.height = Math.floor(H * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  }
  window.addEventListener('resize', resizeCanvas);
  resizeCanvas();

  let camX = 0, camY = 0;

  function iso(gx, gy, gz = 0) {
    return {
      x: (gx - gy) * (TILE_W / 2) - camX + W / 2,
      y: (gx + gy) * (TILE_H / 2) - gz * 28 - camY + H / 2
    };
  }

  function drawIsoTile(gx, gy, gw, gh, fill, stroke = null) {
    const p1 = iso(gx, gy);
    const p2 = iso(gx + gw, gy);
    const p3 = iso(gx + gw, gy + gh);
    const p4 = iso(gx, gy + gh);
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.lineTo(p3.x, p3.y);
    ctx.lineTo(p4.x, p4.y);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }

  function drawIsoBox(gx, gy, gz, dx, dy, dz, colTop, colLeft, colRight, shadow = true) {
    if (shadow && gz === 0) {
      drawIsoTile(gx + 0.08, gy + 0.08, dx + 0.05, dy + 0.05, 'rgba(0,0,0,0.22)');
    }
    const t1 = iso(gx, gy, gz + dz);
    const t2 = iso(gx + dx, gy, gz + dz);
    const t3 = iso(gx + dx, gy + dy, gz + dz);
    const t4 = iso(gx, gy + dy, gz + dz);

    const b2 = iso(gx + dx, gy, gz);
    const b3 = iso(gx + dx, gy + dy, gz);
    const b4 = iso(gx, gy + dy, gz);

    // Left face (facing south-west: gy + dy)
    ctx.beginPath();
    ctx.moveTo(t4.x, t4.y);
    ctx.lineTo(t3.x, t3.y);
    ctx.lineTo(b3.x, b3.y);
    ctx.lineTo(b4.x, b4.y);
    ctx.closePath();
    ctx.fillStyle = colLeft;
    ctx.fill();

    // Right face (facing south-east: gx + dx)
    ctx.beginPath();
    ctx.moveTo(t2.x, t2.y);
    ctx.lineTo(t3.x, t3.y);
    ctx.lineTo(b3.x, b3.y);
    ctx.lineTo(b2.x, b2.y);
    ctx.closePath();
    ctx.fillStyle = colRight;
    ctx.fill();

    // Top face
    ctx.beginPath();
    ctx.moveTo(t1.x, t1.y);
    ctx.lineTo(t2.x, t2.y);
    ctx.lineTo(t3.x, t3.y);
    ctx.lineTo(t4.x, t4.y);
    ctx.closePath();
    ctx.fillStyle = colTop;
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  function drawSignLabel(gx, gy, gz, text, bg = '#1e293b', fg = '#fde68a') {
    const p = iso(gx, gy, gz);
    ctx.save();
    ctx.font = '900 11px Nunito, sans-serif';
    const tw = ctx.measureText(text).width + 16;
    const rx = p.x - tw / 2;
    const ry = p.y - 24;
    ctx.fillStyle = bg;
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 1.6;
    roundRect(ctx, rx, ry, tw, 22, 7);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = fg;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, p.x, ry + 11.5);
    ctx.restore();
  }

  function roundRect(c, x, y, w, h, r) {
    c.beginPath();
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.closePath();
  }

  function drawCharacter(gx, gy, opts = {}) {
    const p = iso(gx, gy, 0);
    const t = performance.now() / 1000;
    const walking = !!opts.walking;
    const bob = walking ? Math.abs(Math.sin(t * 10)) * 4 : Math.sin(t * 2.5 + gx) * 1;
    const legSwing = walking ? Math.sin(t * 10) * 5 : 0;

    ctx.save();
    // Shadow
    ctx.fillStyle = 'rgba(0,0,0,0.32)';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + 2, 13, 6.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Legs
    ctx.lineCap = 'round';
    ctx.lineWidth = 5;
    ctx.strokeStyle = opts.pants || '#334155';
    ctx.beginPath();
    ctx.moveTo(p.x - 4, p.y - 14 - bob);
    ctx.lineTo(p.x - 4 - legSwing * 0.5, p.y - 2);
    ctx.moveTo(p.x + 4, p.y - 14 - bob);
    ctx.lineTo(p.x + 4 + legSwing * 0.5, p.y - 2);
    ctx.stroke();

    // Torso (Indonesian warung shirt + striped sarung accent for Mas Joko)
    ctx.fillStyle = opts.shirt || '#dc2626';
    roundRect(ctx, p.x - 10, p.y - 34 - bob, 20, 22, 7);
    ctx.fill();

    if (opts.isPlayer) {
      // Iconic horizontal white stripe & draped sarung/apron like Warung Life Sim
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(p.x - 10, p.y - 25 - bob, 20, 4);
      ctx.fillStyle = '#1e3a8a';
      ctx.fillRect(p.x - 8, p.y - 20 - bob, 16, 8);
      // Warm apron tie
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(p.x - 10, p.y - 21 - bob, 20, 2.5);
    }

    // Head
    ctx.fillStyle = '#e5a97c';
    ctx.beginPath();
    ctx.arc(p.x, p.y - 43 - bob, 10.5, 0, Math.PI * 2);
    ctx.fill();

    // Hair or Peci / Hijab
    if (opts.peci) {
      ctx.fillStyle = '#111827';
      roundRect(ctx, p.x - 9, p.y - 54 - bob, 18, 9, 3);
      ctx.fill();
    } else if (opts.hijab) {
      ctx.fillStyle = opts.shirt || '#8b5cf6';
      ctx.beginPath();
      ctx.arc(p.x, p.y - 44 - bob, 11.5, Math.PI * 0.85, Math.PI * 2.15);
      ctx.fill();
    } else {
      ctx.fillStyle = '#1f1612';
      ctx.beginPath();
      ctx.arc(p.x, p.y - 45 - bob, 10.5, Math.PI, Math.PI * 2);
      ctx.fill();
    }

    // Eyes
    ctx.fillStyle = '#1f1612';
    ctx.fillRect(p.x - 4, p.y - 44 - bob, 2.2, 2.5);
    ctx.fillRect(p.x + 2, p.y - 44 - bob, 2.2, 2.5);

    // Optional label / order bubble
    if (opts.bubble) {
      ctx.font = '800 11px Nunito, sans-serif';
      const bw = Math.max(66, ctx.measureText(opts.bubble).width + 16);
      const bx = p.x - bw / 2;
      const by = p.y - 84 - bob;
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = opts.urgent ? '#ef4444' : '#f59e0b';
      ctx.lineWidth = 2;
      roundRect(ctx, bx, by, bw, 24, 9);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#0f172a';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(opts.bubble, p.x, by + 12.5);

      // Patience bar under bubble
      if (typeof opts.patience === 'number') {
        ctx.fillStyle = '#e2e8f0';
        ctx.fillRect(bx + 6, by + 26, bw - 12, 4);
        ctx.fillStyle = opts.patience > 0.45 ? '#22c55e' : (opts.patience > 0.2 ? '#f59e0b' : '#ef4444');
        ctx.fillRect(bx + 6, by + 26, (bw - 12) * Math.max(0, opts.patience), 4);
      }
    } else if (opts.tag) {
      ctx.font = '800 10px Nunito, sans-serif';
      const tw = ctx.measureText(opts.tag).width + 10;
      ctx.fillStyle = 'rgba(15,23,42,0.82)';
      roundRect(ctx, p.x - tw / 2, p.y - 72 - bob, tw, 17, 5);
      ctx.fill();
      ctx.fillStyle = '#fde68a';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(opts.tag, p.x, p.y - 63 - bob);
    }

    ctx.restore();
  }

  /* ---------------- SCENE RENDERERS ---------------- */
  function getTimeColors() {
    const h = (state.timeMin / 60) % 24;
    if (h >= 5 && h < 8) return { bg: '#221c18', tint: 'rgba(255, 195, 110, 0.09)', sky: '#7dd3fc', isNight: false };
    if (h >= 8 && h < 16) return { bg: '#1c1816', tint: 'rgba(255, 245, 220, 0.03)', sky: '#38bdf8', isNight: false };
    if (h >= 16 && h < 18.5) return { bg: '#211512', tint: 'rgba(249, 115, 22, 0.16)', sky: '#fb923c', isNight: false };
    return { bg: '#0f121e', tint: 'rgba(15, 23, 55, 0.34)', sky: '#1e293b', isNight: true };
  }

  function drawHomeScene() {
    const tc = getTimeColors();
    // Wooden plank floor (8x8)
    for (let x = 0; x < 8; x++) {
      for (let y = 0; y < 8; y++) {
        const shade = (x + y) % 2 === 0 ? '#c89b6e' : '#be8f60';
        drawIsoTile(x, y, 1, 1, shade, 'rgba(92,55,28,0.22)');
      }
    }

    // Back-left wall (y = 0) & Back-right wall (x = 0)
    // Left cutaway wall (along x = 0..8, y = 0)
    const wl1 = iso(0, 0, 0), wl2 = iso(8, 0, 0), wl3 = iso(8, 0, 3.3), wl4 = iso(0, 0, 3.3);
    ctx.beginPath();
    ctx.moveTo(wl1.x, wl1.y); ctx.lineTo(wl2.x, wl2.y); ctx.lineTo(wl3.x, wl3.y); ctx.lineTo(wl4.x, wl4.y);
    ctx.closePath();
    ctx.fillStyle = '#e7d5be';
    ctx.fill();

    // Right cutaway wall (along x = 0, y = 0..8)
    const wr1 = iso(0, 0, 0), wr2 = iso(0, 8, 0), wr3 = iso(0, 8, 3.3), wr4 = iso(0, 0, 3.3);
    ctx.beginPath();
    ctx.moveTo(wr1.x, wr1.y); ctx.lineTo(wr2.x, wr2.y); ctx.lineTo(wr3.x, wr3.y); ctx.lineTo(wr4.x, wr4.y);
    ctx.closePath();
    ctx.fillStyle = '#f2e4d0';
    ctx.fill();

    // Window with blue curtains on right-facing wall (x = 0, y = 2..4.6)
    const win1 = iso(0.02, 2.2, 1.1), win2 = iso(0.02, 4.6, 1.1), win3 = iso(0.02, 4.6, 2.6), win4 = iso(0.02, 2.2, 2.6);
    ctx.beginPath();
    ctx.moveTo(win1.x, win1.y); ctx.lineTo(win2.x, win2.y); ctx.lineTo(win3.x, win3.y); ctx.lineTo(win4.x, win4.y);
    ctx.closePath();
    ctx.fillStyle = tc.sky;
    ctx.fill();
    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = 4;
    ctx.stroke();

    // Blue curtains
    ctx.fillStyle = '#0284c7';
    ctx.beginPath();
    ctx.moveTo(win4.x, win4.y); ctx.lineTo(iso(0.03, 2.8, 2.6).x, iso(0.03, 2.8, 2.6).y);
    ctx.lineTo(iso(0.03, 2.5, 0.9).x, iso(0.03, 2.5, 0.9).y); ctx.lineTo(iso(0.03, 2.1, 0.9).x, iso(0.03, 2.1, 0.9).y);
    ctx.closePath(); ctx.fill();

    // Wall clock & Calendar on left wall (y = 0)
    const clk = iso(5.2, 0.05, 2.2);
    ctx.fillStyle = '#fffbeb';
    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(clk.x, clk.y, 13, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = '#1e293b'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(clk.x, clk.y); ctx.lineTo(clk.x, clk.y - 7); ctx.moveTo(clk.x, clk.y); ctx.lineTo(clk.x + 5, clk.y + 2); ctx.stroke();

    // Sajadah (prayer mat) on floor
    drawIsoTile(3.6, 4.9, 1.5, 2.2, '#e5d3a1', '#b45309');
    drawIsoTile(3.8, 5.1, 1.1, 1.8, '#15803d', '#fde68a');

    // Doormat KELUAR at bottom-left edge
    drawIsoTile(1.3, 6.9, 1.8, 0.9, '#991b1b', '#fbbf24');
    const dm = iso(2.2, 7.35, 0.05);
    ctx.save();
    ctx.font = '900 10px Nunito, sans-serif';
    ctx.fillStyle = '#fde68a';
    ctx.textAlign = 'center';
    ctx.fillText('KELUAR', dm.x, dm.y + 3);
    ctx.restore();

    // TV Cabinet (x: 0.2..1.2, y: 4.4..6.2)
    drawIsoBox(0.2, 4.4, 0, 1.0, 1.8, 0.85, '#92400e', '#78350f', '#5c2b0e');
    // TV screen
    drawIsoBox(0.35, 4.65, 0.85, 0.35, 1.3, 0.85, '#1e293b', '#0f172a', '#38bdf8', false);

    // Bedside table + lamp (x: 0.2..1.1, y: 0.3..1.3)
    drawIsoBox(0.2, 0.3, 0, 0.95, 1.0, 0.8, '#a16207', '#854d0e', '#713f12');
    drawIsoBox(0.45, 0.55, 0.8, 0.45, 0.45, 0.5, '#fef08a', '#facc15', '#eab308', false);

    // Bed with batik blanket (x: 1.5..4.1, y: 0.3..2.5)
    drawIsoBox(1.5, 0.3, 0, 2.6, 2.1, 0.55, '#92400e', '#78350f', '#5c2b0e');
    drawIsoBox(1.6, 0.4, 0.55, 2.4, 1.9, 0.25, '#fef3c7', '#e5e7eb', '#d1d5db', false);
    // Batik blanket
    drawIsoBox(2.2, 0.4, 0.8, 1.8, 1.9, 0.14, '#b45309', '#92400e', '#78350f', false);
    // Pillow
    drawIsoBox(1.65, 0.55, 0.8, 0.55, 1.6, 0.2, '#ffffff', '#e2e8f0', '#cbd5e1', false);

    // Wooden Wardrobe (x: 6.1..7.5, y: 0.3..1.8)
    drawIsoBox(6.1, 0.3, 0, 1.4, 1.5, 2.35, '#92400e', '#78350f', '#5c2b0e');

    // Warm lamp glow
    const lp = iso(0.7, 0.8, 1.2);
    const grad = ctx.createRadialGradient(lp.x, lp.y, 4, lp.x, lp.y, 95);
    grad.addColorStop(0, 'rgba(255, 220, 120, 0.36)');
    grad.addColorStop(1, 'rgba(255, 220, 120, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.arc(lp.x, lp.y, 95, 0, Math.PI * 2); ctx.fill();

    // Player
    drawCharacter(state.player.x, state.player.y, {
      isPlayer: true,
      walking: inputVec.mag > 0.1
    });

    // Helper hints
    drawSignLabel(2.8, 1.2, 1.7, '🛌 Kasur (Tidur)', 'rgba(15,23,42,0.75)', '#fde68a');
  }

  function drawVillageScene() {
    const tc = getTimeColors();
    // Ground grass + paving road (14 x 10)
    for (let x = 0; x < 14; x++) {
      for (let y = 0; y < 10; y++) {
        let col = '#65a30d';
        if (y >= 4 && y <= 7) col = (x + y) % 2 === 0 ? '#9ca3af' : '#94a3b8'; // Paving road
        else if (y === 3 || y === 8) col = '#cbd5e1'; // Sidewalk
        else col = (x + y) % 2 === 0 ? '#5c9436' : '#52852f';
        drawIsoTile(x, y, 1, 1, col, 'rgba(0,0,0,0.08)');
      }
    }

    // House 1: Rumah Mas Joko (x: 1..4.5, y: 0.4..2.8)
    drawIsoBox(1, 0.4, 0, 3.6, 2.4, 2.3, '#c2410c', '#fef3c7', '#e7d5be');
    drawIsoBox(0.8, 0.2, 2.3, 4.0, 2.8, 0.45, '#9a3412', '#7c2d12', '#6b210e', false);
    // Door
    drawIsoBox(2.4, 2.75, 0, 0.9, 0.15, 1.5, '#78350f', '#92400e', '#5c2b0e', false);
    drawSignLabel(2.8, 2.9, 2.2, '🏠 RUMAH MAS JOKO');

    // House 2: Rumah Mba Giska & Warga (x: 6..10, y: 0.4..2.8)
    drawIsoBox(6, 0.4, 0, 4.0, 2.4, 2.4, '#0f766e', '#e0f2fe', '#bae6fd');
    drawIsoBox(5.8, 0.2, 2.4, 4.4, 2.8, 0.45, '#115e59', '#134e4a', '#0f3f3c', false);
    drawIsoBox(7.5, 2.75, 0, 0.9, 0.15, 1.5, '#78350f', '#92400e', '#5c2b0e', false);
    drawSignLabel(8.0, 2.9, 2.3, '🏡 RUMAH MBA GISKA');

    // Fence & Potted Plants
    for (let x = 0; x < 14; x += 3) {
      drawIsoBox(x + 0.3, 8.2, 0, 0.55, 0.55, 0.45, '#b45309', '#92400e', '#78350f');
      drawIsoBox(x + 0.35, 8.25, 0.45, 0.45, 0.45, 0.55, '#22c55e', '#16a34a', '#15803d', false);
    }

    // Streetlamps with warm night glow
    [4.8, 10.6].forEach(lx => {
      drawIsoBox(lx, 3.1, 0, 0.2, 0.2, 2.4, '#334155', '#1e293b', '#0f172a');
      drawIsoBox(lx - 0.1, 3.0, 2.4, 0.4, 0.4, 0.3, '#fef08a', '#fde047', '#f59e0b', false);
      if (tc.isNight || (state.timeMin / 60) >= 16.5) {
        const gp = iso(lx, 3.1, 2.3);
        const g = ctx.createRadialGradient(gp.x, gp.y, 4, gp.x, gp.y, 90);
        g.addColorStop(0, 'rgba(255, 210, 90, 0.45)');
        g.addColorStop(1, 'rgba(255, 210, 90, 0)');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(gp.x, gp.y, 90, 0, Math.PI * 2); ctx.fill();
      }
    });

    // NPC Mba Giska (for side job)
    drawCharacter(8.0, 3.5, { shirt: '#ec4899', hijab: true, tag: '💼 Mba Giska (Kerja)' });

    // Road sign to Lapak & Masjid
    drawSignLabel(12.6, 5.5, 1.3, '⛺ KE LAPAK PECEL LELE & MASJID ▸', '#1e3a8a', '#fde047');

    // Wandering villagers + Player sorted by depth (x+y)
    const actors = [
      ...streetWalkers.map(w => ({ x: w.x, y: w.y, draw: () => drawCharacter(w.x, w.y, { shirt: w.shirt, walking: true }) })),
      { x: state.player.x, y: state.player.y, draw: () => drawCharacter(state.player.x, state.player.y, { isPlayer: true, walking: inputVec.mag > 0.1 }) }
    ];
    actors.sort((a, b) => (a.x + a.y) - (b.x + b.y));
    actors.forEach(a => a.draw());
  }

  function drawLapakScene() {
    const tc = getTimeColors();
    // 14 x 11 Isometric Area: Left-Top = Tenda Pecel Lele Lamongan, Right = Masjid Al-Ikhlas, Center/Bottom = Street & Lesehan
    for (let x = 0; x < 14; x++) {
      for (let y = 0; y < 11; y++) {
        let col = '#65a30d';
        if (y >= 6 && y <= 9) col = (x + y) % 2 === 0 ? '#8c94a0' : '#808894'; // Street
        else if (y === 5 || y === 10) col = '#cbd5e1'; // Sidewalk
        else if (x >= 9) col = (x + y) % 2 === 0 ? '#dcfce7' : '#bbf7d0'; // Masjid courtyard tiles
        else col = (x + y) % 2 === 0 ? '#d6c6b2' : '#cbb8a1'; // Lapak ground
        drawIsoTile(x, y, 1, 1, col, 'rgba(0,0,0,0.08)');
      }
    }

    /* ----- TENDA PECEL LELE BERKAH LAMONGAN (x: 1.0..7.5, y: 0.6..4.8) ----- */
    // Tikar Lesehan Floor
    drawIsoTile(1.3, 2.2, 5.8, 2.6, state.upgrades.lesehan ? '#0d9488' : '#b45309', '#fde68a');
    drawIsoTile(1.5, 2.4, 5.4, 2.2, state.upgrades.lesehan ? '#14b8a6' : '#d97706');

    // Back wall cloth / Spanduk Pecel Lele Lamongan!
    const sp1 = iso(1.0, 0.7, 0.2), sp2 = iso(7.5, 0.7, 0.2), sp3 = iso(7.5, 0.7, 2.5), sp4 = iso(1.0, 0.7, 2.5);
    ctx.beginPath();
    ctx.moveTo(sp1.x, sp1.y); ctx.lineTo(sp2.x, sp2.y); ctx.lineTo(sp3.x, sp3.y); ctx.lineTo(sp4.x, sp4.y);
    ctx.closePath();
    ctx.fillStyle = state.tentOpen ? '#facc15' : '#64748b';
    ctx.fill();
    ctx.strokeStyle = state.upgrades.spanduk ? '#38bdf8' : '#dc2626';
    ctx.lineWidth = state.upgrades.spanduk ? 4.5 : 3;
    ctx.stroke();

    // Red top stripe on Spanduk Pecel Lele
    const sr1 = iso(1.0, 0.7, 1.85), sr2 = iso(7.5, 0.7, 1.85);
    ctx.beginPath();
    ctx.moveTo(sr1.x, sr1.y); ctx.lineTo(sr2.x, sr2.y); ctx.lineTo(sp3.x, sp3.y); ctx.lineTo(sp4.x, sp4.y);
    ctx.closePath();
    ctx.fillStyle = state.tentOpen ? '#dc2626' : '#475569';
    ctx.fill();

    // Spanduk Text (skewed nicely along top)
    const spMid = iso(4.25, 0.72, 2.1);
    ctx.save();
    ctx.translate(spMid.x, spMid.y);
    ctx.rotate(Math.atan2(sp2.y - sp1.y, sp2.x - sp1.x));
    ctx.font = '900 14px Nunito, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fef08a';
    ctx.fillText('PECEL LELE BERKAH LAMONGAN', 0, 2);
    ctx.font = '800 10px Nunito, sans-serif';
    ctx.fillStyle = '#15803d';
    ctx.fillText('🐟 LELE  🍗 AYAM  🦆 BEBEK  🌶️ SAMBAL TERASI', 0, 21);
    ctx.restore();

    // Tent Poles
    [[1.0, 0.7], [7.5, 0.7], [1.0, 4.8], [7.5, 4.8]].forEach(([px, py]) => {
      drawIsoBox(px, py, 0, 0.16, 0.16, 2.7, '#94a3b8', '#64748b', '#475569', false);
    });

    // Gerobak Etalase Kaca (Glass display showcase at x: 1.4..3.5, y: 1.0..1.9)
    drawIsoBox(1.4, 1.0, 0, 2.1, 0.9, 1.05, '#b45309', '#92400e', '#78350f');
    drawIsoBox(1.5, 1.05, 1.05, 1.9, 0.8, 0.65, 'rgba(224,242,254,0.72)', 'rgba(186,230,253,0.55)', 'rgba(125,211,252,0.5)', false);
    // Display fried lele & ayam inside showcase
    const dispP = iso(2.4, 1.45, 1.2);
    ctx.font = '14px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('🐟🍗🦆🥬', dispP.x, dispP.y);

    // Kompor & Wajan Gorengan (x: 3.8..5.1, y: 1.0..1.9)
    drawIsoBox(3.8, 1.0, 0, 1.3, 0.9, 0.95, '#475569', '#334155', '#1e293b');
    const wokP = iso(4.45, 1.45, 1.08);
    ctx.fillStyle = '#0f172a';
    ctx.beginPath(); ctx.ellipse(wokP.x, wokP.y, 18, 10, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = state.tentOpen ? '#f59e0b' : '#334155';
    ctx.beginPath(); ctx.ellipse(wokP.x, wokP.y, 13, 7, 0, 0, Math.PI * 2); ctx.fill();
    if (state.upgrades.wajan) {
      ctx.fillStyle = '#0f172a';
      ctx.beginPath(); ctx.ellipse(wokP.x + 22, wokP.y + 8, 14, 8, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = state.tentOpen ? '#fbbf24' : '#334155';
      ctx.beginPath(); ctx.ellipse(wokP.x + 22, wokP.y + 8, 10, 5.5, 0, 0, Math.PI * 2); ctx.fill();
    }

    // Meja Cobek Sambal Terasi (x: 5.4..6.8, y: 1.0..1.9)
    drawIsoBox(5.4, 1.0, 0, 1.4, 0.9, 0.95, '#a16207', '#854d0e', '#713f12');
    const cobP = iso(6.1, 1.45, 1.08);
    ctx.fillStyle = '#52525b';
    ctx.beginPath(); ctx.ellipse(cobP.x, cobP.y, state.upgrades.cobek ? 18 : 13, state.upgrades.cobek ? 10 : 7.5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#dc2626';
    ctx.beginPath(); ctx.ellipse(cobP.x, cobP.y, state.upgrades.cobek ? 11 : 8, state.upgrades.cobek ? 6 : 4.5, 0, 0, Math.PI * 2); ctx.fill();

    // Lesehan Low Wooden Tables (3 default, 5 if upgraded)
    const seatTables = getLesehanSeats();
    seatTables.forEach(s => {
      drawIsoBox(s.tx, s.ty, 0, 1.05, 0.75, 0.42, '#d97706', '#b45309', '#92400e');
    });

    /* ----- MASJID AL-IKHLAS (x: 9.6..13.2, y: 0.6..4.4) ----- */
    drawIsoBox(9.6, 0.8, 0, 3.4, 3.2, 2.4, '#f8fafc', '#e2e8f0', '#cbd5e1');
    // Green Roof & Dome
    drawIsoBox(9.4, 0.6, 2.4, 3.8, 3.6, 0.4, '#15803d', '#166534', '#14532d', false);
    const domeP = iso(11.3, 2.4, 3.0);
    ctx.fillStyle = '#16a34a';
    ctx.beginPath(); ctx.arc(domeP.x, domeP.y, 28, Math.PI, 0); ctx.fill();
    ctx.strokeStyle = '#fbbf24'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(domeP.x, domeP.y - 28); ctx.lineTo(domeP.x, domeP.y - 38); ctx.stroke();
    drawSignLabel(11.2, 4.4, 2.3, '🕌 MASJID AL-IKHLAS', '#064e3b', '#bbf7d0');

    // Kang Hasan at Masjid
    drawCharacter(10.6, 4.9, { shirt: '#f8fafc', peci: true, tag: state.mosqueHelped ? 'Kang Hasan' : '❗ Kang Hasan' });

    // Blue-Orange Striped Tarpaulin Canopy Roof (semi-transparent top so player/customers stay visible!)
    ctx.save();
    ctx.globalAlpha = 0.78;
    const roofStripes = 6;
    for (let i = 0; i < roofStripes; i++) {
      const sx = 1.0 + i * (6.5 / roofStripes);
      const sw = 6.5 / roofStripes;
      const col = i % 2 === 0 ? '#1d4ed8' : '#f97316';
      const r1 = iso(sx, 0.7, 2.68), r2 = iso(sx + sw, 0.7, 2.68), r3 = iso(sx + sw, 4.85, 2.55), r4 = iso(sx, 4.85, 2.55);
      ctx.beginPath();
      ctx.moveTo(r1.x, r1.y); ctx.lineTo(r2.x, r2.y); ctx.lineTo(r3.x, r3.y); ctx.lineTo(r4.x, r4.y);
      ctx.closePath();
      ctx.fillStyle = col;
      ctx.fill();
    }
    ctx.restore();

    // Warm glowing bulbs under Tenda when OPEN!
    if (state.tentOpen) {
      [2.2, 4.2, 6.2].forEach(bx => {
        const bp = iso(bx, 3.2, 2.1);
        const g = ctx.createRadialGradient(bp.x, bp.y, 6, bp.x, bp.y, 115);
        g.addColorStop(0, 'rgba(255, 215, 95, 0.42)');
        g.addColorStop(1, 'rgba(255, 215, 95, 0)');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(bp.x, bp.y, 115, 0, Math.PI * 2); ctx.fill();
      });
    }

    // Smoke particles from sizzling wok
    smokeParticles.forEach(pt => {
      const sp = iso(pt.x, pt.y, pt.z);
      ctx.fillStyle = `rgba(255,255,255,${pt.alpha.toFixed(2)})`;
      ctx.beginPath(); ctx.arc(sp.x, sp.y, pt.r, 0, Math.PI * 2); ctx.fill();
    });

    // Depth-sorted characters (Customers + Player)
    const actors = [
      ...customers.map(c => ({
        x: c.x,
        y: c.y,
        draw: () => drawCharacter(c.x, c.y, {
          shirt: c.shirt,
          walking: c.state === 'entering' || c.state === 'leaving',
          bubble: c.state === 'waiting' ? `${c.item.emoji} ${c.item.name.split(' ')[0]}!` : (c.state === 'eating' ? '😋 Mantap!' : null),
          patience: c.state === 'waiting' ? (c.patience / c.maxPatience) : undefined,
          urgent: c.state === 'waiting' && (c.patience / c.maxPatience) < 0.25
        })
      })),
      {
        x: state.player.x,
        y: state.player.y,
        draw: () => drawCharacter(state.player.x, state.player.y, { isPlayer: true, walking: inputVec.mag > 0.1 })
      }
    ];
    actors.sort((a, b) => (a.x + a.y) - (b.x + b.y));
    actors.forEach(a => a.draw());

    // Road sign back to Village
    drawSignLabel(1.4, 7.6, 1.3, '◂ KE RUMAH WARGA', '#1e293b', '#fde68a');

    // Floating money / XP popups
    floatingTexts.forEach(ft => {
      const fp = iso(ft.x, ft.y, ft.z);
      ctx.save();
      ctx.globalAlpha = Math.max(0, ft.life);
      ctx.font = '900 14px Nunito, sans-serif';
      ctx.textAlign = 'center';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 3;
      ctx.strokeText(ft.text, fp.x, fp.y);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, fp.x, fp.y);
      ctx.restore();
    });
  }

  function getLesehanSeats() {
    const base = [
      { tx: 1.8, ty: 3.1, sx: 2.3, sy: 4.1 },
      { tx: 3.6, ty: 3.1, sx: 4.1, sy: 4.1 },
      { tx: 5.4, ty: 3.1, sx: 5.9, sy: 4.1 }
    ];
    if (state.upgrades.lesehan) {
      base.push(
        { tx: 2.6, ty: 4.4, sx: 3.1, sy: 5.2 },
        { tx: 4.8, ty: 4.4, sx: 5.3, sy: 5.2 }
      );
    }
    return base;
  }

  /* ---------------- INPUT (JOYSTICK + KEYBOARD + CANVAS TAP) ---------------- */
  const inputVec = { x: 0, y: 0, mag: 0 };
  const keys = {};

  window.addEventListener('keydown', e => { keys[e.key.toLowerCase()] = true; });
  window.addEventListener('keyup', e => { keys[e.key.toLowerCase()] = false; });

  // Virtual Joystick (Touch + Mouse)
  const joyZone = document.getElementById('joystickZone');
  const joyKnob = document.getElementById('joystickKnob');
  let joyActive = false, joyId = null, joyCenter = { x: 0, y: 0 };

  function updateJoy(cx, cy) {
    const dx = cx - joyCenter.x;
    const dy = cy - joyCenter.y;
    const maxR = 36;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(dist, maxR);
    const ang = Math.atan2(dy, dx);
    const kx = Math.cos(ang) * clamped;
    const ky = Math.sin(ang) * clamped;
    joyKnob.style.transform = `translate(${kx}px, ${ky}px)`;
    // Map screen direction into isometric grid axes!
    const nx = kx / maxR;
    const ny = ky / maxR;
    inputVec.x = nx * 0.7 + ny * 0.9;
    inputVec.y = ny * 0.9 - nx * 0.7;
    const m = Math.hypot(inputVec.x, inputVec.y);
    if (m > 1) { inputVec.x /= m; inputVec.y /= m; }
    inputVec.mag = Math.min(1, dist / maxR);
  }

  function resetJoy() {
    joyActive = false;
    joyId = null;
    joyKnob.style.transform = 'translate(0px, 0px)';
    inputVec.x = 0; inputVec.y = 0; inputVec.mag = 0;
  }

  joyZone.addEventListener('touchstart', e => {
    const t = e.changedTouches[0];
    joyActive = true;
    joyId = t.identifier;
    const rect = joyZone.getBoundingClientRect();
    joyCenter = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    updateJoy(t.clientX, t.clientY);
  }, { passive: true });

  window.addEventListener('touchmove', e => {
    if (!joyActive) return;
    for (const t of e.changedTouches) {
      if (t.identifier === joyId) updateJoy(t.clientX, t.clientY);
    }
  }, { passive: true });

  window.addEventListener('touchend', e => {
    if (!joyActive) return;
    for (const t of e.changedTouches) {
      if (t.identifier === joyId) resetJoy();
    }
  });

  joyZone.addEventListener('mousedown', e => {
    joyActive = true;
    const rect = joyZone.getBoundingClientRect();
    joyCenter = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    updateJoy(e.clientX, e.clientY);
  });
  window.addEventListener('mousemove', e => { if (joyActive) updateJoy(e.clientX, e.clientY); });
  window.addEventListener('mouseup', () => { if (joyActive) resetJoy(); });

  // Tap customer directly on canvas to cook & serve!
  canvas.addEventListener('click', e => {
    if (mode !== 'playing' || paused || state.scene !== 'lapak') return;
    const rect = canvas.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    for (const c of customers) {
      if (c.state !== 'waiting') continue;
      const cp = iso(c.x, c.y, 0.9);
      if (Math.hypot(mx - cp.x, my - cp.y) < 48) {
        openCookModal(c);
        return;
      }
    }
  });

  /* ---------------- CONTEXTUAL ACTION DETECTION ---------------- */
  let currentContext = null;

  function detectContextAction() {
    const px = state.player.x, py = state.player.y;
    currentContext = null;

    if (state.scene === 'home') {
      if (Math.hypot(px - 2.8, py - 2.2) < 1.9) {
        currentContext = { icon: '🛌', label: 'Tidur (Simpan)', fn: doSleep };
      } else if (Math.hypot(px - 2.2, py - 7.0) < 1.6) {
        currentContext = { icon: '🚪', label: 'Keluar ke Jalan Kampung', fn: () => changeScene('village', 2.8, 3.6) };
      }
    } else if (state.scene === 'village') {
      if (Math.hypot(px - 2.8, py - 3.0) < 1.6) {
        currentContext = { icon: '🏠', label: 'Masuk Rumah Mas Joko', fn: () => changeScene('home', 2.4, 6.2) };
      } else if (Math.hypot(px - 8.0, py - 3.6) < 1.7) {
        currentContext = { icon: '💼', label: 'Kerja Sampingan Mba Giska', fn: () => doSideJob('sj_giska') };
      } else if (px > 11.4) {
        currentContext = { icon: '⛺', label: 'Ke Lapak Pecel Lele', fn: () => changeScene('lapak', 2.2, 7.2) };
      }
    } else if (state.scene === 'lapak') {
      // Nearest waiting customer first!
      const waiting = customers.find(c => c.state === 'waiting' && Math.hypot(px - c.x, py - c.y) < 2.6);
      if (waiting) {
        currentContext = { icon: '🍳', label: `Layani ${waiting.name}`, fn: () => openCookModal(waiting) };
      } else if (Math.hypot(px - 10.6, py - 5.0) < 1.9) {
        currentContext = { icon: '🕌', label: state.mosqueHelped ? 'Kerja Masjid (Haji Doni)' : 'Bantu Kang Hasan (Masjid)', fn: doMasjidInteraction };
      } else if (px < 1.8 && py > 5.8) {
        currentContext = { icon: '🚶', label: 'Ke Rumah Warga', fn: () => changeScene('village', 11.2, 5.5) };
      } else if (Math.hypot(px - 4.2, py - 2.8) < 2.4) {
        currentContext = {
          icon: state.tentOpen ? '🔒' : '🔥',
          label: state.tentOpen ? 'Tutup Tenda' : 'Buka Tenda Pecel Lele',
          fn: toggleTent
        };
      }
    }

    const btn = document.getElementById('btnContextAction');
    if (currentContext) {
      document.getElementById('contextIcon').textContent = currentContext.icon;
      document.getElementById('contextLabel').textContent = currentContext.label;
      btn.classList.remove('hidden');
    } else {
      btn.classList.add('hidden');
    }
  }

  function changeScene(target, tx, ty) {
    SFX.click();
    const labelMap = {
      home: 'Menuju Rumah Mas Joko...',
      village: 'Menuju Rumah Warga...',
      lapak: 'Menuju Tenda Pecel Lele...'
    };
    runTransition(labelMap[target] || 'Memuat...', 'Memuat...', () => {
      state.scene = target;
      state.player.x = tx;
      state.player.y = ty;
      initSceneEntities();
      saveGame();
    });
  }

  function initSceneEntities() {
    streetWalkers = [];
    if (state.scene === 'village') {
      streetWalkers = [
        { x: 2, y: 5.2, dir: 1, speed: 0.9, shirt: '#3b82f6' },
        { x: 10, y: 6.4, dir: -1, speed: 0.75, shirt: '#f59e0b' }
      ];
    }
    const lapakBar = document.getElementById('lapakBar');
    if (state.scene === 'lapak') lapakBar.classList.remove('hidden');
    else lapakBar.classList.add('hidden');
  }

  /* ---------------- SLEEP, SIDE JOBS & MASJID ---------------- */
  function doSleep() {
    SFX.click();
    runTransition('Selamat tidur, Mas Joko...', 'Permainan disimpan.', () => {
      state.day += 1;
      state.dayOfMonth += 1;
      if (state.dayOfMonth > 30) { state.dayOfMonth = 1; state.monthName = 'Feb'; }
      state.timeMin = 5 * 60;
      state.energy = 100;
      state.tentOpen = false;
      state.sideJobsDoneToday = {};
      customers = [];
      lowEnergyWarned = false;

      // DANA+ daily 5% interest!
      if (state.danaPlus > 0) {
        const interest = Math.round(state.danaPlus * 0.05);
        state.danaPlus += interest;
        addLedger('Bunga Harian DANA+ (5%)', interest);
      }

      saveGame();

      setTimeout(() => {
        const dayName = getDayName();
        addChat('GRUP WARGA RT 05 - PAK RT', `Selamat pagi warga! Hari ${dayName} cerah, semangat cari rezeki ya Mas Joko!`);
        queueDialog([
          {
            speaker: 'Mas Joko',
            avatar: '👨🏽',
            text: `Alhamdulillah, sudah pagi hari ${dayName}! Energi penuh 100%. Ayo cek stok lele & sambal di HP lalu buka lapak!`
          }
        ]);
      }, 650);
    });
  }

  function doSideJob(jobId) {
    const job = SIDE_JOBS.find(j => j.id === jobId);
    if (!job) return;
    if (state.sideJobsDoneToday[jobId]) {
      showToast('✅', 'Sudah Dikerjakan', 'Kerja sampingan ini sudah selesai hari ini. Besok lagi ya!');
      return;
    }
    if (state.energy < job.energyCost) {
      SFX.warn();
      showToast('😴', 'Energi Kurang!', 'Ngopi dulu lewat bar Energi di atas, atau tidur di rumah.');
      return;
    }
    state.energy = Math.max(0, state.energy - job.energyCost);
    state.timeMin += 45;
    state.money += job.pay;
    state.sideJobsDoneToday[jobId] = true;
    addLedger(`Kerja Sampingan: ${job.title}`, job.pay);
    addXp(20);
    SFX.coin();
    vibrate(40);
    queueDialog([
      {
        speaker: jobId === 'sj_giska' ? 'Mba Giska' : 'Haji Doni',
        avatar: jobId === 'sj_giska' ? '👩🏽' : '👴🏽',
        text: `Makasih banyak ya Mas Joko sudah bantu! Ini upahnya ${rp(job.pay)}. Semoga pecel lelenya makin laris!`
      }
    ]);
    saveGame();
    updateHUD();
  }

  function doMasjidInteraction() {
    if (!state.mosqueHelped) {
      if (state.energy < 15) {
        SFX.warn();
        showToast('😴', 'Energi Kurang!', 'Istirahat atau ngopi dulu ya Mas Joko.');
        return;
      }
      state.energy -= 15;
      state.timeMin += 40;
      state.mosqueHelped = true;
      state.reputation = Math.min(5.0, +(state.reputation + 0.25).toFixed(2));
      SFX.levelUp();
      queueDialog([
        {
          speaker: 'Kang Hasan',
          avatar: '🧑🏽',
          text: 'Alhamdulillah, teras Masjid Al-Ikhlas sudah bersih kinclong! Makasih Mas Joko, warga RT 05 makin respek sama lapak pecel lele Mas!'
        }
      ]);
      checkMissionRewards();
      saveGame();
      updateHUD();
    } else {
      doSideJob('sj_masjid');
    }
  }

  /* ---------------- TENDA PECEL LELE & CUSTOMER AI ---------------- */
  function toggleTent() {
    SFX.click();
    if (!state.tentOpen) {
      if (state.stock.sambal <= 0 || (state.stock.lele <= 0 && state.stock.ayam <= 0 && state.stock.bebek <= 0 && state.stock.tahuTempe <= 0)) {
        SFX.warn();
        showToast('⚠️', 'Stok Bahan Kosong!', 'Buka HP → Belanja untuk beli Lele & Bahan Sambal dulu ya!');
        return;
      }
      state.tentOpen = true;
      showToast('🔥', 'TENDA PECEL LELE DIBUKA!', 'Wajan sudah panas, bau sambal terasi mengundang pembeli!');
      spawnCustomer();
    } else {
      state.tentOpen = false;
      customers.forEach(c => { if (c.state !== 'leaving') c.state = 'leaving'; });
      showToast('🔒', 'Tenda Ditutup', 'Lapak ditutup sementara. Jangan lupa cek Buku Kas & istirahat.');
    }
    updateHUD();
    saveGame();
  }

  function getAvailableMenus() {
    return MENU_ITEMS.filter(item => {
      for (const [k, need] of Object.entries(item.req)) {
        if ((state.stock[k] || 0) < need) return false;
      }
      return true;
    });
  }

  function spawnCustomer() {
    const seats = getLesehanSeats();
    const occupied = new Set(customers.filter(c => c.state !== 'leaving').map(c => c.seatIdx));
    let freeSeat = -1;
    for (let i = 0; i < seats.length; i++) {
      if (!occupied.has(i)) { freeSeat = i; break; }
    }
    if (freeSeat === -1) return;

    const avail = getAvailableMenus();
    if (avail.length === 0) return;

    const profile = CUSTOMER_NAMES[Math.floor(Math.random() * CUSTOMER_NAMES.length)];
    const item = avail[Math.floor(Math.random() * avail.length)];
    const maxPatience = state.upgrades.kipas ? 58 : 42;

    customers.push({
      id: Date.now() + Math.random(),
      name: profile.name,
      avatar: profile.avatar,
      shirt: profile.shirt,
      item,
      seatIdx: freeSeat,
      targetX: seats[freeSeat].sx,
      targetY: seats[freeSeat].sy,
      x: 12.8,
      y: 7.4 + (Math.random() - 0.5) * 0.8,
      state: 'entering', // entering | waiting | eating | leaving
      patience: maxPatience,
      maxPatience,
      eatTimer: 0
    });
  }

  /* ---------------- COOKING & SERVING MINI-GAME ---------------- */
  function openCookModal(cust) {
    if (state.energy < 4) {
      SFX.warn();
      showToast('😴', 'Mas Joko Kelelahan!', 'Klik bar Energi untuk ngopi/makan dulu!');
      return;
    }
    // Verify stock
    for (const [k, need] of Object.entries(cust.item.req)) {
      if ((state.stock[k] || 0) < need) {
        SFX.warn();
        showToast('⚠️', 'Stok Habis!', `Bahan untuk ${cust.item.name} habis. Beli lewat HP → Belanja!`);
        return;
      }
    }

    activeCookCustomer = cust;
    cookState = { fry: 0, ulek: 0 };
    paused = true;

    document.getElementById('cookCustAvatar').textContent = cust.avatar;
    document.getElementById('cookCustName').textContent = cust.name;
    document.getElementById('cookOrderText').textContent = `Pesanan: ${cust.item.emoji} ${cust.item.name}`;
    document.getElementById('fryItemEmoji').textContent = cust.item.emoji;
    document.getElementById('fryProgress').style.width = '0%';
    document.getElementById('ulekCount').textContent = '0 / 3 Ulekan';

    const price = calcFinalPrice(cust.item);
    document.getElementById('servePricePreview').textContent = `Total: ${rp(price)}`;

    document.getElementById('stepFry').className = 'cook-step active';
    document.getElementById('stepSambal').className = 'cook-step';
    document.getElementById('stepServe').className = 'cook-step';
    document.getElementById('btnFryTap').disabled = false;
    document.getElementById('btnUlekTap').disabled = true;
    document.getElementById('btnServeDone').disabled = true;

    document.getElementById('cookModal').classList.remove('hidden');
  }

  function calcFinalPrice(item) {
    const base = state.prices[item.id] || item.defaultPrice;
    const cobekBonus = state.upgrades.cobek ? 1.2 : 1.0;
    return Math.round(base * cobekBonus);
  }

  document.getElementById('btnFryTap').addEventListener('click', () => {
    if (!activeCookCustomer) return;
    SFX.sizzle();
    vibrate(20);
    const step = state.upgrades.wajan ? 50 : 34;
    cookState.fry = Math.min(100, cookState.fry + step);
    document.getElementById('fryProgress').style.width = cookState.fry + '%';
    if (cookState.fry >= 100) {
      document.getElementById('stepFry').className = 'cook-step done';
      document.getElementById('btnFryTap').disabled = true;
      document.getElementById('stepSambal').className = 'cook-step active';
      document.getElementById('btnUlekTap').disabled = false;
    }
  });

  document.getElementById('btnUlekTap').addEventListener('click', () => {
    if (!activeCookCustomer) return;
    SFX.ulek();
    vibrate(25);
    cookState.ulek += 1;
    document.getElementById('ulekCount').textContent = `${cookState.ulek} / 3 Ulekan`;
    if (cookState.ulek >= 3) {
      document.getElementById('stepSambal').className = 'cook-step done';
      document.getElementById('btnUlekTap').disabled = true;
      document.getElementById('stepServe').className = 'cook-step active';
      document.getElementById('btnServeDone').disabled = false;
    }
  });

  document.getElementById('btnServeDone').addEventListener('click', () => {
    if (!activeCookCustomer) return;
    const cust = activeCookCustomer;
    for (const [k, need] of Object.entries(cust.item.req)) {
      state.stock[k] = Math.max(0, (state.stock[k] || 0) - need);
    }

    const earn = calcFinalPrice(cust.item);
    const fastTip = cust.patience / cust.maxPatience > 0.55 ? 2000 : 0;
    const total = earn + fastTip;

    state.money += total;
    state.energy = Math.max(0, state.energy - 5);
    state.totalServed += 1;
    const priceRatio = (state.prices[cust.item.id] || cust.item.defaultPrice) / cust.item.defaultPrice;
    const repGain = priceRatio <= 1.15 ? (state.upgrades.kipas ? 0.12 : 0.08) : -0.04;
    state.reputation = Math.max(1.0, Math.min(5.0, +(state.reputation + repGain).toFixed(2)));

    addLedger(`Jual ${cust.item.name}`, total);
    addXp(18);
    SFX.coin();
    vibrate(45);

    floatingTexts.push({
      x: cust.x, y: cust.y, z: 1.8,
      text: `+${rp(total)}${fastTip ? ' +Tip!' : ''}`,
      color: '#4ade80',
      life: 1.4
    });

    cust.state = 'eating';
    cust.eatTimer = 4.5;

    activeCookCustomer = null;
    document.getElementById('cookModal').classList.add('hidden');
    paused = false;

    checkMissionRewards();
    saveGame();
    updateHUD();
  });

  document.getElementById('btnCloseCook').addEventListener('click', () => {
    activeCookCustomer = null;
    document.getElementById('cookModal').classList.add('hidden');
    paused = false;
  });

  /* ---------------- SMARTPHONE APPS (HP MAS JOKO) ---------------- */
  function openPhone(app = null) {
    SFX.click();
    activePhoneApp = app;
    paused = true;
    document.getElementById('phoneModal').classList.remove('hidden');
    renderPhone();
  }

  function closePhone() {
    SFX.click();
    document.getElementById('phoneModal').classList.add('hidden');
    activePhoneApp = null;
    paused = false;
    updateHUD();
  }

  function renderPhone() {
    document.getElementById('spTime').textContent = formatTime(state.timeMin);
    document.getElementById('spDate').textContent = `${getDayName().toUpperCase()}, ${state.dayOfMonth} ${state.monthName.toUpperCase()} • HARI ${state.day}`;
    document.getElementById('spBalance').textContent = rp(state.money);
    document.getElementById('spLevel').textContent = `LEVEL LAPAK ${state.level} • DANA+ ${rp(state.danaPlus)}`;

    const body = document.getElementById('spBody');
    const unreadChats = state.chats.filter(c => c.unread).length;

    if (!activePhoneApp) {
      const apps = [
        { id: 'wasap', name: 'Wasap', icon: '💬', bg: '#22c55e', badge: unreadChats },
        { id: 'belanja', name: 'Belanja', icon: '🛒', bg: '#f97316' },
        { id: 'dana', name: 'DANA+', icon: '💳', bg: '#0ea5e9' },
        { id: 'upgrade', name: 'Upgrade', icon: '🛠️', bg: '#eab308' },
        { id: 'kas', name: 'Buku Kas', icon: '📒', bg: '#8b5cf6' },
        { id: 'menu', name: 'Atur Menu', icon: '🏷️', bg: '#ec4899' },
        { id: 'promosi', name: 'Promosi', icon: '📢', bg: '#ef4444' },
        { id: 'misi', name: 'Misi', icon: '📋', bg: '#14b8a6' },
        { id: 'peta', name: 'Peta Desa', icon: '🗺️', bg: '#6366f1' }
      ];
      body.innerHTML = `<div class="sp-grid">${apps.map(a => `
        <button class="sp-app" data-open-app="${a.id}">
          <div class="sp-app-icon" style="background:${a.bg}">${a.icon}</div>
          <span class="sp-app-name">${a.name}</span>
          ${a.badge ? `<span class="mini-badge">${a.badge}</span>` : ''}
        </button>
      `).join('')}</div>`;
      body.querySelectorAll('[data-open-app]').forEach(btn => {
        btn.addEventListener('click', () => {
          SFX.click();
          activePhoneApp = btn.dataset.openApp;
          renderPhone();
        });
      });
      return;
    }

    if (activePhoneApp === 'wasap') {
      state.chats.forEach(c => c.unread = false);
      body.innerHTML = `
        <div class="app-section-title"><span>💬 Wasap Warga RT 05</span></div>
        ${state.chats.map(c => `
          <div class="chat-bubble">
            <span class="chat-time">${c.time}</span>
            <div class="chat-sender">${c.sender}</div>
            <div class="chat-msg">${c.msg}</div>
          </div>
        `).join('')}
      `;
    } else if (activePhoneApp === 'belanja') {
      body.innerHTML = `
        <div class="app-section-title"><span>🛒 Belanja Bahan Pecel Lele</span></div>
        ${SHOP_STOCK.map(s => `
          <div class="app-card">
            <div class="app-card-col">
              <h4>${s.emoji} ${s.name}</h4>
              <p>${s.desc} • <strong>Stok: ${state.stock[s.id] || 0}</strong></p>
            </div>
            <button class="buy-pill" data-buy-stock="${s.id}" ${state.money < s.price ? 'disabled' : ''}>${rp(s.price)}</button>
          </div>
        `).join('')}
      `;
      body.querySelectorAll('[data-buy-stock]').forEach(btn => {
        btn.addEventListener('click', () => {
          const item = SHOP_STOCK.find(x => x.id === btn.dataset.buyStock);
          if (!item || state.money < item.price) return;
          state.money -= item.price;
          state.stock[item.id] = (state.stock[item.id] || 0) + item.qty;
          addLedger(`Belanja ${item.name}`, -item.price);
          SFX.coin();
          saveGame();
          renderPhone();
          updateHUD();
        });
      });
    } else if (activePhoneApp === 'dana') {
      body.innerHTML = `
        <div class="app-section-title"><span>💳 DANA+ & Transfer Kampung</span></div>
        <div class="app-card">
          <div class="app-card-col">
            <h4>Saldo Tabungan DANA+</h4>
            <p style="font-size:15px;color:#38bdf8;font-weight:900">${rp(state.danaPlus)}</p>
            <p>Bunga otomatis +5% setiap kamu tidur!</p>
          </div>
        </div>
        <div class="app-card">
          <div class="app-card-col"><h4>Setor ke DANA+</h4><p>Pindahkan uang kas ke tabungan</p></div>
          <button class="buy-pill blue" id="btnDanaDeposit" ${state.money < 25000 ? 'disabled' : ''}>+Rp25.000</button>
        </div>
        <div class="app-card">
          <div class="app-card-col"><h4>Tarik dari DANA+</h4><p>Ambil saldo kembali ke dompet</p></div>
          <button class="buy-pill amber" id="btnDanaWithdraw" ${state.danaPlus <= 0 ? 'disabled' : ''}>Tarik Semua</button>
        </div>
        <div class="app-card">
          <div class="app-card-col">
            <h4>❤️ Kirim Uang ke Emak (Kampung)</h4>
            <p>Terkirim: ${rp(state.sentHomeTotal)} / Rp100.000</p>
          </div>
          <button class="buy-pill" id="btnSendHome" ${state.money < 50000 ? 'disabled' : ''}>Kirim Rp50rb</button>
        </div>
      `;
      const dep = document.getElementById('btnDanaDeposit');
      if (dep) dep.addEventListener('click', () => {
        if (state.money < 25000) return;
        state.money -= 25000;
        state.danaPlus += 25000;
        addLedger('Setor Tabungan DANA+', -25000);
        SFX.coin();
        checkMissionRewards();
        saveGame(); renderPhone(); updateHUD();
      });
      const wd = document.getElementById('btnDanaWithdraw');
      if (wd) wd.addEventListener('click', () => {
        if (state.danaPlus <= 0) return;
        const amt = state.danaPlus;
        state.money += amt;
        state.danaPlus = 0;
        addLedger('Tarik Tabungan DANA+', amt);
        SFX.coin();
        saveGame(); renderPhone(); updateHUD();
      });
      const sh = document.getElementById('btnSendHome');
      if (sh) sh.addEventListener('click', () => {
        if (state.money < 50000) return;
        state.money -= 50000;
        state.sentHomeTotal += 50000;
        addLedger('Kirim Uang untuk Emak di Kampung', -50000);
        SFX.coin();
        addChat('EMAK DI KAMPUNG', 'Alhamdulillah Le, uangnya sudah masuk! Semoga lapak pecel lele makin berkah!');
        checkMissionRewards();
        saveGame(); renderPhone(); updateHUD();
      });
    } else if (activePhoneApp === 'upgrade') {
      body.innerHTML = `
        <div class="app-section-title"><span>🛠️ Upgrade Lapak Pecel Lele</span></div>
        ${UPGRADES.map(u => {
          const owned = !!state.upgrades[u.id];
          return `
            <div class="app-card">
              <div class="app-card-col">
                <h4>${u.emoji} ${u.name}</h4>
                <p>${u.desc}</p>
              </div>
              <button class="buy-pill ${owned ? 'blue' : 'amber'}" data-buy-upg="${u.id}" ${(owned || state.money < u.price) ? 'disabled' : ''}>
                ${owned ? 'TERPASANG ✓' : rp(u.price)}
              </button>
            </div>
          `;
        }).join('')}
      `;
      body.querySelectorAll('[data-buy-upg]').forEach(btn => {
        btn.addEventListener('click', () => {
          const u = UPGRADES.find(x => x.id === btn.dataset.buyUpg);
          if (!u || state.upgrades[u.id] || state.money < u.price) return;
          state.money -= u.price;
          state.upgrades[u.id] = true;
          addLedger(`Upgrade: ${u.name}`, -u.price);
          addXp(50);
          SFX.levelUp();
          saveGame(); renderPhone(); updateHUD();
        });
      });
    } else if (activePhoneApp === 'kas') {
      const inc = state.ledger.filter(l => l.amount > 0).reduce((s, l) => s + l.amount, 0);
      const exp = state.ledger.filter(l => l.amount < 0).reduce((s, l) => s + Math.abs(l.amount), 0);
      body.innerHTML = `
        <div class="app-section-title"><span>📒 Buku Kas Lapak</span></div>
        <div class="app-card">
          <div class="app-card-col">
            <p>Total Masuk: <strong style="color:#4ade80">${rp(inc)}</strong></p>
            <p>Total Keluar: <strong style="color:#f87171">${rp(exp)}</strong></p>
          </div>
        </div>
        ${state.ledger.slice(0, 18).map(l => `
          <div class="app-card">
            <div class="app-card-col">
              <h4>${l.label}</h4>
              <p>Hari ke-${l.day}</p>
            </div>
            <strong style="font-size:12px;color:${l.amount >= 0 ? '#4ade80' : '#f87171'}">${l.amount >= 0 ? '+' : ''}${rp(l.amount)}</strong>
          </div>
        `).join('')}
      `;
    } else if (activePhoneApp === 'menu') {
      body.innerHTML = `
        <div class="app-section-title"><span>🏷️ Atur Harga Menu</span></div>
        ${MENU_ITEMS.map(m => {
          const p = state.prices[m.id] || m.defaultPrice;
          return `
            <div class="app-card">
              <div class="app-card-col">
                <h4>${m.emoji} ${m.name}</h4>
                <p>Harga wajar: ${rp(m.defaultPrice)} • Sekarang: <strong style="color:#4ade80">${rp(p)}</strong></p>
              </div>
              <div style="display:flex;gap:4px">
                <button class="buy-pill amber" data-p-dec="${m.id}">-</button>
                <button class="buy-pill" data-p-inc="${m.id}">+</button>
              </div>
            </div>
          `;
        }).join('')}
      `;
      body.querySelectorAll('[data-p-dec]').forEach(b => b.addEventListener('click', () => {
        const m = MENU_ITEMS.find(x => x.id === b.dataset.pDec);
        state.prices[m.id] = Math.max(m.minP, (state.prices[m.id] || m.defaultPrice) - 1000);
        SFX.click(); saveGame(); renderPhone();
      }));
      body.querySelectorAll('[data-p-inc]').forEach(b => b.addEventListener('click', () => {
        const m = MENU_ITEMS.find(x => x.id === b.dataset.pInc);
        state.prices[m.id] = Math.min(m.maxP, (state.prices[m.id] || m.defaultPrice) + 1000);
        SFX.click(); saveGame(); renderPhone();
      }));
    } else if (activePhoneApp === 'promosi') {
      const promoActive = state.timeMin < state.promoUntil;
      body.innerHTML = `
        <div class="app-section-title"><span>📢 Promosi Lapak</span></div>
        ${promoActive ? `<div class="app-card"><p style="color:#4ade80;font-weight:800">✨ Promosi sedang aktif! Pembeli berdatangan lebih cepat.</p></div>` : ''}
        ${PROMOS.map(pr => `
          <div class="app-card">
            <div class="app-card-col">
              <h4>📢 ${pr.name}</h4>
              <p>${pr.desc}</p>
            </div>
            <button class="buy-pill amber" data-buy-promo="${pr.id}" ${state.money < pr.price ? 'disabled' : ''}>${rp(pr.price)}</button>
          </div>
        `).join('')}
      `;
      body.querySelectorAll('[data-buy-promo]').forEach(b => b.addEventListener('click', () => {
        const pr = PROMOS.find(x => x.id === b.dataset.buyPromo);
        if (!pr || state.money < pr.price) return;
        state.money -= pr.price;
        state.promoUntil = state.timeMin + pr.durationMin;
        state.promoMult = pr.mult;
        addLedger(`Promosi: ${pr.name}`, -pr.price);
        SFX.levelUp();
        showToast('📢', pr.name, 'Warga mulai berdatangan ke Tenda Pecel Lele!');
        saveGame(); renderPhone(); updateHUD();
      }));
    } else if (activePhoneApp === 'misi') {
      const ms = getMissions();
      body.innerHTML = `
        <div class="app-section-title"><span>📋 Daftar Misi</span></div>
        ${ms.map(m => `
          <div class="app-card">
            <div class="app-card-col">
              <h4>${m.done ? '✅' : '⏳'} ${m.title}</h4>
              <p>${m.desc}</p>
              <p style="color:#4ade80">Hadiah: ${rp(m.rewardMoney)} + ${m.rewardXp} XP</p>
            </div>
          </div>
        `).join('')}
      `;
    } else if (activePhoneApp === 'peta') {
      body.innerHTML = `
        <div class="app-section-title"><span>🗺️ Peta Desa & Fast Travel</span></div>
        <div class="app-card">
          <div class="app-card-col"><h4>🏠 Rumah Mas Joko</h4><p>Tempat tidur, simpan game & pulihkan energi</p></div>
          <button class="buy-pill blue" data-tp="home">Pergi</button>
        </div>
        <div class="app-card">
          <div class="app-card-col"><h4>🏡 Rumah Warga RT 05</h4><p>Kerja sampingan Mba Giska & interaksi tetangga</p></div>
          <button class="buy-pill blue" data-tp="village">Pergi</button>
        </div>
        <div class="app-card">
          <div class="app-card-col"><h4>⛺ Tenda Pecel Lele & Masjid</h4><p>Buka lapak jualan pecel lele & kunjungi Masjid Al-Ikhlas</p></div>
          <button class="buy-pill" data-tp="lapak">Pergi</button>
        </div>
      `;
      body.querySelectorAll('[data-tp]').forEach(b => b.addEventListener('click', () => {
        const dest = b.dataset.tp;
        closePhone();
        if (dest === 'home') changeScene('home', 4.2, 4.4);
        else if (dest === 'village') changeScene('village', 4.5, 5.2);
        else changeScene('lapak', 4.2, 5.5);
      }));
    }
  }

  /* ---------------- HUD SYNC ---------------- */
  function updateHUD() {
    document.getElementById('hudTime').textContent = formatTime(state.timeMin);
    document.getElementById('hudDate').textContent = `${getDayName()}, ${state.dayOfMonth} ${state.monthName}`;

    const fullStars = Math.round(state.reputation);
    document.getElementById('hudStars').textContent = '★'.repeat(fullStars) + '☆'.repeat(5 - fullStars);
    document.getElementById('hudRepVal').textContent = state.reputation.toFixed(1);

    const ePct = Math.round(state.energy);
    const eBar = document.getElementById('hudEnergyBar');
    eBar.style.width = ePct + '%';
    eBar.className = 'energy-bar-fill' + (ePct < 20 ? ' low' : (ePct < 45 ? ' warn' : ''));
    document.getElementById('hudEnergyText').textContent = ePct + '%';

    document.getElementById('hudLocation').textContent = getSceneDisplayName(state.scene);
    document.getElementById('hudLevelNum').textContent = state.level;
    document.getElementById('hudXpBar').style.width = Math.min(100, Math.round((state.xp / state.xpNext) * 100)) + '%';
    document.getElementById('hudMoney').textContent = rp(state.money);

    const chip = document.getElementById('hudStallStatus');
    chip.textContent = state.tentOpen ? 'TENDA BUKA' : 'TENDA TUTUP';
    chip.className = 'stall-chip ' + (state.tentOpen ? 'open' : 'closed');

    const toggleBtn = document.getElementById('btnToggleTent');
    const lblToggle = document.getElementById('lblToggleTent');
    if (state.tentOpen) {
      toggleBtn.classList.add('open-state');
      lblToggle.textContent = 'TUTUP TENDA';
    } else {
      toggleBtn.classList.remove('open-state');
      lblToggle.textContent = 'BUKA TENDA';
    }

    const lowStock = state.stock.lele <= 1 || state.stock.sambal <= 2;
    document.getElementById('badgeLowStock').classList.toggle('hidden', !lowStock);

    // Phone badge count
    const unread = state.chats.filter(c => c.unread).length + (lowStock ? 1 : 0);
    const pBadge = document.getElementById('phoneBadge');
    pBadge.textContent = unread;
    pBadge.classList.toggle('hidden', unread === 0);

    // Sound icon
    document.getElementById('btnToggleSound').textContent = SFX.enabled ? '🔊' : '🔇';

    // Missions Panel
    const missions = getMissions();
    const doneCnt = missions.filter(m => m.done).length;
    document.getElementById('missionCount').textContent = `${doneCnt}/${missions.length}`;
    document.getElementById('missionList').innerHTML = missions.slice(0, 4).map(m => `
      <div class="quest-item ${m.type === 'SIDEQUEST' ? 'side' : ''} ${m.done ? 'done' : ''}">
        <span class="quest-tag">${m.done ? 'SELESAI' : 'MISI ' + m.type}</span>
        <div class="quest-title">${m.title}</div>
        <div class="quest-desc">${m.desc}</div>
        <div class="quest-reward">+${rp(m.rewardMoney)}</div>
      </div>
    `).join('');

    // Side Jobs Panel
    document.getElementById('sideJobList').innerHTML = SIDE_JOBS.map(j => {
      const done = !!state.sideJobsDoneToday[j.id];
      return `
        <div class="quest-item side ${done ? 'done' : ''}">
          <div class="quest-title">${j.title}</div>
          <div class="quest-desc">${String(j.startH).padStart(2,'0')}.00-${String(j.endH).padStart(2,'0')}.00 • ${j.loc}</div>
          <div class="quest-reward">${done ? '✓ Sudah dikerjakan' : rp(j.pay)}</div>
        </div>
      `;
    }).join('');

    // Save summary in main menu
    document.getElementById('saveSummary').textContent =
      `Lapak Pecel Lele Berkah • Hari ${state.day} • ${rp(state.money)} • Level ${state.level}`;
  }

  /* ---------------- MAIN LOOP ---------------- */
  let lastTs = performance.now();

  function update(dt) {
    if (mode === 'menu' || mode === 'splash') {
      // Live lively smoke in menu background
      if (Math.random() < 0.14) {
        smokeParticles.push({ x: 4.45 + (Math.random() - 0.5) * 0.3, y: 1.45, z: 1.2, r: 6, alpha: 0.45 });
      }
      smokeParticles.forEach(p => { p.z += dt * 0.9; p.r += dt * 4; p.alpha -= dt * 0.25; });
      smokeParticles = smokeParticles.filter(p => p.alpha > 0.02);
      return;
    }

    if (paused) return;

    // Keyboard movement fallback (WASD / Arrows)
    let kx = 0, ky = 0;
    if (keys['w'] || keys['arrowup']) ky -= 1;
    if (keys['s'] || keys['arrowdown']) ky += 1;
    if (keys['a'] || keys['arrowleft']) kx -= 1;
    if (keys['d'] || keys['arrowright']) kx += 1;
    if (kx !== 0 || ky !== 0) {
      inputVec.x = kx * 0.7 + ky * 0.9;
      inputVec.y = ky * 0.9 - kx * 0.7;
      const m = Math.hypot(inputVec.x, inputVec.y) || 1;
      inputVec.x /= m; inputVec.y /= m; inputVec.mag = 1;
    } else if (!joyActive) {
      inputVec.x = 0; inputVec.y = 0; inputVec.mag = 0;
    }

    // Player Movement
    if (inputVec.mag > 0.08) {
      const slow = state.energy < 20 ? 0.52 : 1.0;
      const spd = 3.2 * slow * inputVec.mag;
      state.player.x += inputVec.x * spd * dt;
      state.player.y += inputVec.y * spd * dt;

      // Scene Bounds
      if (state.scene === 'home') {
        state.player.x = Math.max(0.8, Math.min(7.2, state.player.x));
        state.player.y = Math.max(1.2, Math.min(7.4, state.player.y));
      } else if (state.scene === 'village') {
        state.player.x = Math.max(0.8, Math.min(13.0, state.player.x));
        state.player.y = Math.max(3.1, Math.min(7.9, state.player.y));
      } else {
        state.player.x = Math.max(0.8, Math.min(12.8, state.player.x));
        state.player.y = Math.max(2.1, Math.min(9.5, state.player.y));
      }
    }

    // In-game clock (~1.25 game minutes per real second)
    state.timeMin += dt * 1.25;
    if (state.timeMin >= 24 * 60) {
      state.timeMin -= 24 * 60;
      state.day += 1;
      state.dayOfMonth += 1;
    }

    // Energy warning < 20%
    if (state.energy < 20 && !lowEnergyWarned) {
      lowEnergyWarned = true;
      SFX.warn();
      showToast('😴', 'Energi Mas Joko di bawah 20%!', 'Jalan jadi pelan. Klik bar Energi untuk ngopi/makan, atau pulang tidur!', 5500);
    } else if (state.energy >= 25) {
      lowEnergyWarned = false;
    }

    // Street walkers
    streetWalkers.forEach(w => {
      w.x += w.dir * w.speed * dt;
      if (w.x > 12.5) w.dir = -1;
      if (w.x < 1.2) w.dir = 1;
    });

    // Lapak customers & wok smoke
    if (state.tentOpen && state.scene === 'lapak') {
      if (Math.random() < 0.22) {
        smokeParticles.push({ x: 4.45 + (Math.random() - 0.5) * 0.25, y: 1.45, z: 1.15, r: 5, alpha: 0.48 });
      }
      const hr = (state.timeMin / 60) % 24;
      const eveningBonus = (hr >= 17 && hr <= 22) ? 1.55 : 1.0;
      const spandukBonus = state.upgrades.spanduk ? 1.45 : 1.0;
      const promoBonus = state.timeMin < state.promoUntil ? state.promoMult : 1.0;
      const spawnInterval = Math.max(2.6, 8.2 / (eveningBonus * spandukBonus * promoBonus));

      lastCustomerSpawn += dt;
      if (lastCustomerSpawn >= spawnInterval) {
        lastCustomerSpawn = 0;
        spawnCustomer();
      }
    }

    // Update customers
    customers.forEach(c => {
      if (c.state === 'entering') {
        const dx = c.targetX - c.x, dy = c.targetY - c.y;
        const d = Math.hypot(dx, dy);
        if (d < 0.15) {
          c.x = c.targetX; c.y = c.targetY;
          c.state = 'waiting';
          SFX.notif();
        } else {
          c.x += (dx / d) * 1.9 * dt;
          c.y += (dy / d) * 1.9 * dt;
        }
      } else if (c.state === 'waiting') {
        c.patience -= dt;
        if (c.patience <= 0) {
          c.state = 'leaving';
          state.reputation = Math.max(1.0, +(state.reputation - 0.08).toFixed(2));
          floatingTexts.push({ x: c.x, y: c.y, z: 1.8, text: '😠 Kelamaan!', color: '#f87171', life: 1.3 });
        }
      } else if (c.state === 'eating') {
        c.eatTimer -= dt;
        if (c.eatTimer <= 0) c.state = 'leaving';
      } else if (c.state === 'leaving') {
        c.x += 2.2 * dt;
        c.y += (7.6 - c.y) * 0.8 * dt;
      }
    });
    customers = customers.filter(c => !(c.state === 'leaving' && c.x > 13.5));

    // Particles & floating texts
    smokeParticles.forEach(p => { p.z += dt * 0.95; p.r += dt * 4.5; p.alpha -= dt * 0.3; });
    smokeParticles = smokeParticles.filter(p => p.alpha > 0.02);

    floatingTexts.forEach(ft => { ft.z += dt * 0.9; ft.life -= dt * 0.8; });
    floatingTexts = floatingTexts.filter(ft => ft.life > 0);

    detectContextAction();

    // Auto-save every 25s
    if (Date.now() - lastSaveTs > 25000) {
      lastSaveTs = Date.now();
      saveGame();
    }
  }

  let hudAccum = 0;
  function render(dt) {
    const tc = getTimeColors();
    ctx.fillStyle = tc.bg;
    ctx.fillRect(0, 0, W, H);

    // Camera target
    let targetGx = state.player.x, targetGy = state.player.y;
    if (mode === 'menu' || mode === 'splash') {
      targetGx = 4.6; targetGy = 4.2;
    }
    const desiredCamX = (targetGx - targetGy) * (TILE_W / 2);
    const desiredCamY = (targetGx + targetGy) * (TILE_H / 2) - 24;
    camX += (desiredCamX - camX) * Math.min(1, dt * 6);
    camY += (desiredCamY - camY) * Math.min(1, dt * 6);

    if (mode === 'menu' || mode === 'splash') {
      const prevOpen = state.tentOpen;
      state.tentOpen = true;
      drawLapakScene();
      state.tentOpen = prevOpen;
    } else if (state.scene === 'home') {
      drawHomeScene();
    } else if (state.scene === 'village') {
      drawVillageScene();
    } else {
      drawLapakScene();
    }

    // Time-of-day atmospheric color grading
    ctx.fillStyle = tc.tint;
    ctx.fillRect(0, 0, W, H);

    // Soft vignette for cozy cinematic feel
    const vg = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.72);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(0,0,0,0.38)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, W, H);

    hudAccum += dt;
    if (mode === 'playing' && hudAccum > 0.35) {
      hudAccum = 0;
      updateHUD();
    }
  }

  function loop(now) {
    const dt = Math.min(0.05, (now - lastTs) / 1000);
    lastTs = now;
    update(dt);
    render(dt);
    requestAnimationFrame(loop);
  }

  /* ---------------- UI EVENT WIRING ---------------- */
  function goToMainMenu() {
    mode = 'menu';
    document.getElementById('splashScreen').classList.remove('active');
    document.getElementById('mainMenu').classList.add('active');
    document.getElementById('gameHud').classList.add('hidden');
    updateHUD();
  }

  function startGameplay(isNew = false) {
    SFX.click();
    if (isNew) {
      state = createDefaultState();
      customers = [];
      saveGame();
    }
    mode = 'playing';
    paused = false;
    document.getElementById('mainMenu').classList.remove('active');
    document.getElementById('gameHud').classList.remove('hidden');
    initSceneEntities();
    updateHUD();

    if (!state.introShown) {
      state.introShown = true;
      saveGame();
      queueDialog([
        {
          speaker: 'Mas Joko',
          avatar: '👨🏽',
          text: 'Selamat datang di Pecel Lele Life Simulator! Ini rumah sederhanaku. Gunakan joystick di kiri bawah untuk berjalan.'
        },
        {
          speaker: 'Mas Joko',
          avatar: '👨🏽',
          text: 'Keluar lewat keset "KELUAR", jalan ke Area Lapak & Masjid, lalu buka Tenda Pecel Lele Berkah untuk mulai jualan!'
        }
      ]);
    }
  }

  document.getElementById('splashScreen').addEventListener('click', () => { SFX.click(); goToMainMenu(); });
  setTimeout(() => { if (mode === 'splash') goToMainMenu(); }, 2800);

  document.getElementById('btnContinue').addEventListener('click', () => startGameplay(false));
  document.getElementById('btnNewGame').addEventListener('click', () => startGameplay(true));
  document.getElementById('btnExit').addEventListener('click', () => {
    SFX.click();
    if (window.AndroidBridge && window.AndroidBridge.exitApp) {
      window.AndroidBridge.exitApp();
    } else {
      showToast('👋', 'Keluar Aplikasi', 'Tutup tab browser atau tekan tombol kembali di HP Android.');
    }
  });

  document.getElementById('btnSettings').addEventListener('click', () => {
    SFX.click();
    document.getElementById('genericTitle').textContent = '⚙️ Pengaturan';
    document.getElementById('genericBody').innerHTML = `
      <div class="popup-list">
        <div class="popup-item">
          <div><strong>🔊 Efek Suara Game</strong><div class="sub">Suara gorengan, cobek & notifikasi</div></div>
          <button class="buy-pill blue" id="btnSetSound">${SFX.enabled ? 'AKTIF' : 'MATI'}</button>
        </div>
        <div class="popup-item">
          <div><strong>🗑️ Hapus Save Data</strong><div class="sub">Ulangi progres dari Hari ke-1</div></div>
          <button class="buy-pill amber" id="btnResetSave">Reset</button>
        </div>
      </div>
    `;
    document.getElementById('genericModal').classList.remove('hidden');
    document.getElementById('btnSetSound').addEventListener('click', e => {
      SFX.setEnabled(!SFX.enabled);
      state.soundEnabled = SFX.enabled;
      e.target.textContent = SFX.enabled ? 'AKTIF' : 'MATI';
      saveGame(); updateHUD();
    });
    document.getElementById('btnResetSave').addEventListener('click', () => {
      localStorage.removeItem(SAVE_KEY);
      state = createDefaultState();
      updateHUD();
      document.getElementById('genericModal').classList.add('hidden');
      showToast('🗑️', 'Save Direset', 'Data permainan dikembalikan ke Hari 1.');
    });
  });

  document.getElementById('btnGuide').addEventListener('click', () => {
    SFX.click();
    document.getElementById('genericTitle').textContent = '📖 Panduan Main Pecel Lele';
    document.getElementById('genericBody').innerHTML = `
      <p class="popup-desc">
        1. <strong>Bergerak:</strong> Geser joystick kiri bawah (atau WASD di PC).<br/><br/>
        2. <strong>Buka Tenda Pecel Lele:</strong> Keluar rumah → jalan ke kanan menuju <em>Lapak & Masjid</em> → tekan <strong>BUKA TENDA</strong>.<br/><br/>
        3. <strong>Layani Pembeli:</strong> Dekati atau ketuk pembeli yang duduk di lesehan → Goreng lauk di wajan → Ulek sambal terasi → Sajikan!<br/><br/>
        4. <strong>Buka HP (Kanan Bawah):</strong> Belanja stok lele/ayam/cabai, cek Wasap warga, tabung di DANA+ (bunga 5%/hari!), upgrade wajan & spanduk neon box, atau Fast Travel lewat Peta Desa.<br/><br/>
        5. <strong>Energi & Tidur:</strong> Klik bar Energi di atas untuk ngopi/makan, atau pulang ke kasur di rumah untuk tidur & simpan otomatis!
      </p>
    `;
    document.getElementById('genericModal').classList.remove('hidden');
  });

  document.getElementById('btnCloseGeneric').addEventListener('click', () => {
    document.getElementById('genericModal').classList.add('hidden');
  });

  // HUD buttons
  document.getElementById('btnContextAction').addEventListener('click', () => {
    if (currentContext && currentContext.fn) currentContext.fn();
  });
  document.getElementById('btnOpenPhone').addEventListener('click', () => openPhone(null));
  document.getElementById('spClose').addEventListener('click', closePhone);
  document.getElementById('spHome').addEventListener('click', () => { SFX.click(); activePhoneApp = null; renderPhone(); });
  document.getElementById('spBack').addEventListener('click', () => {
    if (activePhoneApp) { SFX.click(); activePhoneApp = null; renderPhone(); }
    else closePhone();
  });

  document.getElementById('btnToggleTent').addEventListener('click', toggleTent);
  document.querySelectorAll('[data-phone-app]').forEach(b => {
    b.addEventListener('click', () => openPhone(b.dataset.phoneApp));
  });

  document.getElementById('toggleMissionBtn').addEventListener('click', () => {
    document.getElementById('missionPanel').classList.toggle('collapsed');
  });
  document.getElementById('toggleSideJobBtn').addEventListener('click', () => {
    document.getElementById('sideJobPanel').classList.toggle('collapsed');
  });

  document.getElementById('btnToggleSound').addEventListener('click', () => {
    SFX.setEnabled(!SFX.enabled);
    state.soundEnabled = SFX.enabled;
    saveGame();
    updateHUD();
  });

  document.getElementById('btnPauseMenu').addEventListener('click', () => {
    SFX.click();
    saveGame();
    goToMainMenu();
  });

  document.getElementById('dialogBox').addEventListener('click', () => {
    SFX.click();
    showNextDialog();
  });

  // Energy quick snack modal
  document.getElementById('btnEnergyClick').addEventListener('click', () => {
    SFX.click();
    paused = true;
    document.getElementById('energyModal').classList.remove('hidden');
  });
  document.getElementById('btnCloseEnergy').addEventListener('click', () => {
    document.getElementById('energyModal').classList.add('hidden');
    paused = false;
  });
  document.querySelectorAll('[data-snack]').forEach(btn => {
    btn.addEventListener('click', () => {
      const snacks = {
        kopi: { name: 'Kopi Hitam', cost: 4000, gain: 25 },
        nasiuduk: { name: 'Nasi Uduk', cost: 10000, gain: 50 },
        gorengan: { name: 'Es Teh + Gorengan', cost: 7000, gain: 35 }
      };
      const s = snacks[btn.dataset.snack];
      if (state.money < s.cost) {
        SFX.warn();
        showToast('💸', 'Uang Kurang', 'Saldo belum cukup untuk beli camilan ini.');
        return;
      }
      state.money -= s.cost;
      state.energy = Math.min(100, state.energy + s.gain);
      addLedger(`Makan/Ngopi: ${s.name}`, -s.cost);
      SFX.coin();
      document.getElementById('energyModal').classList.add('hidden');
      paused = false;
      showToast('⚡', `Segar! +${s.gain}% Energi`, `Mas Joko habis menikmati ${s.name}.`);
      saveGame();
      updateHUD();
    });
  });

  // Android Hardware Back Button & Pause Lifecycle Hooks
  window.onAndroidBack = function () {
    if (!document.getElementById('phoneModal').classList.contains('hidden')) {
      if (activePhoneApp) { activePhoneApp = null; renderPhone(); }
      else closePhone();
      return true;
    }
    if (!document.getElementById('cookModal').classList.contains('hidden')) {
      activeCookCustomer = null;
      document.getElementById('cookModal').classList.add('hidden');
      paused = false;
      return true;
    }
    if (!document.getElementById('energyModal').classList.contains('hidden')) {
      document.getElementById('energyModal').classList.add('hidden');
      paused = false;
      return true;
    }
    if (!document.getElementById('genericModal').classList.contains('hidden')) {
      document.getElementById('genericModal').classList.add('hidden');
      return true;
    }
    if (mode === 'playing') {
      saveGame();
      goToMainMenu();
      return true;
    }
    return false;
  };

  window.onAndroidPause = function () {
    saveGame();
  };

  /* ---------------- BOOT ---------------- */
  loadGame();
  resizeCanvas();
  setTimeout(resizeCanvas, 250);
  setTimeout(resizeCanvas, 700);
  updateHUD();
  requestAnimationFrame(loop);
})();
