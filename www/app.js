(() => {
  const DEPTH = 13, MAXLINES = 40, DEEP_LINES = 5, DEEP_MS = 20000;
  const STRENGTHS = [{ n: "Fast", d: 0 }, { n: "Strong", d: 18 }, { n: "Deep", d: 22 }, { n: "Max", d: 26 }];
  let strength = 1, deepInfo = null, deepBy = {}, deepExpected = 0;
  const TIERS = [
    { key: "best",    label: "Best",    color: "129,182,76" },
    { key: "good",    label: "Good",    color: "93,155,224" },
    { key: "average", label: "Average", color: "240,173,50" },
    { key: "mistake", label: "Mistake", color: "224,72,72" }
  ];
  const $ = (s) => document.querySelector(s);
  const chess = new Chess();
  const FILES = "abcdefgh";

  let orient = "w";            // colour shown at the bottom
  let selected = null, targets = [], last = null;
  let info = {}, byDepth = {}, expected = 0, picks = [], curFen = "", arrowsOn = true, engineReady = false, drag = null, pendingPromo = null;

  const boardEl = $("#board");

  // ---------- layout ----------
  function fit() {
    const W = window.innerWidth, H = window.innerHeight;
    const land = W > H * 1.15;
    document.body.classList.toggle("land", land);
    let bs;
    if (land) {
      const sideW = Math.max(240, Math.min(380, W * 0.32));
      bs = Math.min(H - 16 - 56 - 14, W - sideW - 36 - 16 - 24, 900);
    } else {
      bs = Math.min(W - 16 - 28 - 8, 760);
    }
    document.documentElement.style.setProperty("--bs", Math.max(200, Math.floor(bs / 8) * 8) + "px");
  }
  window.addEventListener("orientationchange", () => setTimeout(fit, 150));
  window.addEventListener("resize", fit); fit();

  // ---------- board ----------
  function sqAt(c, r) {
    const file = orient === "w" ? c : 7 - c;
    const rank = orient === "w" ? 7 - r : r;
    return { name: FILES[file] + (rank + 1), file, rank };
  }
  function kingSquareInCheck() {
    if (!chess.inCheck()) return null;
    const t = chess.turn();
    for (const row of chess.board()) for (const p of row) if (p && p.type === "k" && p.color === t) return p.square;
    return null;
  }

  function render() {
    boardEl.innerHTML = "";
    const checkSq = kingSquareInCheck();
    for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
      const { name, file, rank } = sqAt(c, r);
      const d = document.createElement("div");
      d.className = "sq " + ((file + rank) % 2 === 0 ? "dark" : "light");
      d.dataset.sq = name;
      if (last && (last.from === name || last.to === name)) d.classList.add("last");
      if (selected === name) d.classList.add("sel");
      if (checkSq === name) d.classList.add("check");
      if (drag && drag.from === name) d.classList.add("drag");

      if (c === 0) { const e = document.createElement("span"); e.className = "coordR"; e.textContent = rank + 1; d.appendChild(e); }
      if (r === 7) { const e = document.createElement("span"); e.className = "coordF"; e.textContent = FILES[file]; d.appendChild(e); }

      const p = chess.get(name);
      if (p) { const pc = document.createElement("div"); pc.className = "pc"; pc.innerHTML = PIECES[p.color + p.type]; d.appendChild(pc); }

      if (targets.includes(name)) {
        const e = document.createElement("div");
        e.className = p ? "cap" : "mv";
        d.appendChild(e);
      }
      boardEl.appendChild(d);
    }
    renderNames(); drawArrows();
  }

  function renderNames() {
    const top = orient === "w" ? "b" : "w", bot = orient;
    const label = (col, who) => `<span class="dot" style="background:${col === "w" ? "#fff" : "#222"}"></span>${col === "w" ? "White" : "Black"} <span class="muted">${who}</span>`;
    $("#topName").innerHTML = label(top, "(opponent)");
    $("#bottomName").innerHTML = label(bot, "(you)");
  }

  // ---------- moves ----------
  function selectSquare(sq) {
    selected = sq;
    targets = chess.moves({ square: sq, verbose: true }).map((m) => m.to);
  }
  function clearSel() { selected = null; targets = []; }

  function tryMove(from, to) {
    const cands = chess.moves({ square: from, verbose: true }).filter((m) => m.to === to);
    if (!cands.length) return false;
    if (cands[0].promotion) { askPromotion(from, to); return true; }
    doMove(from, to);
    return true;
  }
  function doMove(from, to, promotion) {
    try { chess.move({ from, to, promotion }); } catch (e) { return; }
    last = { from, to }; clearSel(); afterChange();
  }
  function askPromotion(from, to) {
    pendingPromo = { from, to };
    const box = $("#promo"); box.innerHTML = ""; box.classList.remove("hidden");
    const col = chess.turn();
    for (const t of ["q", "r", "b", "n"]) {
      const d = document.createElement("div"); d.innerHTML = PIECES[col + t];
      d.onclick = () => { box.classList.add("hidden"); const p = pendingPromo; pendingPromo = null; doMove(p.from, p.to, t); };
      box.appendChild(d);
    }
  }

  function cancelPromo() { pendingPromo = null; $("#promo").classList.add("hidden"); clearSel(); render(); }

  // click + drag
  boardEl.addEventListener("pointerdown", (e) => {
    if (pendingPromo) { cancelPromo(); return; }
    if (e.button !== 0) return;
    const el = e.target.closest(".sq"); if (!el) return;
    const sq = el.dataset.sq;
    if (selected && targets.includes(sq)) { if (tryMove(selected, sq)) return; }
    const p = chess.get(sq);
    if (p && p.color === chess.turn() && !chess.isGameOver()) {
      selectSquare(sq);
      drag = { from: sq, moved: false, piece: p };
      const g = document.createElement("div"); g.id = "ghost"; g.innerHTML = PIECES[p.color + p.type];
      if (e.pointerType === "touch") g.style.transform = "translate(-50%, -95%)";
      g.style.left = e.clientX + "px"; g.style.top = e.clientY + "px"; document.body.appendChild(g);
    } else clearSel();
    render();
  });
  window.addEventListener("pointermove", (e) => {
    if (!drag) return;
    drag.moved = true;
    const g = $("#ghost"); if (g) { g.style.left = e.clientX + "px"; g.style.top = e.clientY + "px"; }
  });
  window.addEventListener("pointercancel", () => { if (!drag) return; drag = null; const g = $("#ghost"); if (g) g.remove(); clearSel(); render(); });
  window.addEventListener("pointerup", (e) => {
    if (!drag) return;
    const d = drag; drag = null;
    const g = $("#ghost"); if (g) g.remove();
    const el = document.elementFromPoint(e.clientX, e.clientY);
    const sqEl = el && el.closest && el.closest(".sq");
    if (d.moved && sqEl && sqEl.dataset.sq !== d.from) {
      if (!tryMove(d.from, sqEl.dataset.sq)) { clearSel(); render(); }
      else if (!pendingPromo) return;
    } else if (d.moved) { clearSel(); render(); }
    else render();
  });

  // ---------- after any change ----------
  function afterChange() {
    info = {}; byDepth = {}; picks = []; deepInfo = null; deepBy = {};
    renderMoves(); updateTurn(); render(); renderBest(); renderEval();
    analyze();
  }

  function updateTurn() {
    let t;
    if (chess.isCheckmate()) t = "Checkmate — " + (chess.turn() === "w" ? "Black" : "White") + " wins";
    else if (chess.isStalemate()) t = "Stalemate — draw";
    else if (chess.isDraw()) t = "Draw";
    else {
      const mine = chess.turn() === orient;
      t = (chess.turn() === "w" ? "White" : "Black") + " to move — " + (mine ? "your move" : "opponent");
    }
    $("#turnTitle").textContent = t;
  }

  function renderMoves() {
    const h = chess.history(); const box = $("#moves"); box.innerHTML = "";
    for (let i = 0; i < h.length; i += 2) {
      const n = document.createElement("span"); n.className = "n"; n.textContent = i / 2 + 1 + "."; box.appendChild(n);
      for (let j = i; j < i + 2; j++) {
        const m = document.createElement("span"); m.className = "m" + (j === h.length - 1 ? " cur" : ""); m.textContent = h[j] || ""; box.appendChild(m);
      }
    }
    box.scrollTop = box.scrollHeight;
  }

  // ---------- engine ----------
  function analyze() {
    window.api.stop();
    if (chess.isGameOver()) { $("#engineStatus").textContent = "Game over"; return; }
    curFen = chess.fen();
    $("#engineStatus").textContent = engineReady ? "Thinking…" : "Starting engine…";
    expected = Math.min(chess.moves().length, MAXLINES);
    window.api.analyze({ fen: curFen, depth: DEPTH, lines: expected, tag: "full" });
  }
  function startDeep() {
    const D = STRENGTHS[strength].d;
    if (!D || chess.isGameOver() || !Object.keys(info).length) return;
    deepExpected = Math.min(DEEP_LINES, expected);
    deepInfo = null; deepBy = {};
    window.api.analyze({ fen: curFen, depth: D, lines: deepExpected, movetime: DEEP_MS, tag: "deep" });
  }
  window.api.onInfo((d) => {
    if (d.type === "ready") { engineReady = true; if (!Object.keys(info).length) $("#engineStatus").textContent = "Thinking…"; return; }
    if (d.type === "error") { $("#engineStatus").textContent = "Engine error: " + d.text; return; }
    if (d.fen !== curFen) return;
    if (d.type === "done") {
      if (d.tag === "full") startDeep();
      else if (d.tag === "deep") $("#engineStatus").textContent = "Done (deep d" + (deepInfo && deepInfo[1] ? deepInfo[1].depth : "?") + ")";
      return;
    }
    if (d.tag === "deep") {
      (deepBy[d.depth] = deepBy[d.depth] || {})[d.multipv] = d;
      const fd = Object.keys(deepBy).map(Number).filter((k) => Object.keys(deepBy[k]).length >= deepExpected).sort((a, b) => b - a)[0];
      if (fd !== undefined) { deepInfo = deepBy[fd]; picks = classify(info, deepInfo); }
      $("#engineStatus").textContent = "Deepening… d" + d.depth + "/" + STRENGTHS[strength].d;
      renderBest(); renderEval(); drawArrows();
      return;
    }
    (byDepth[d.depth] = byDepth[d.depth] || {})[d.multipv] = d;
    // use the deepest depth for which every legal move has been scored
    const full = Object.keys(byDepth).map(Number).filter((k) => Object.keys(byDepth[k]).length >= expected).sort((a, b) => b - a)[0];
    if (full !== undefined) { info = byDepth[full]; picks = classify(info, deepInfo); }
    $("#engineStatus").textContent = (d.depth >= DEPTH && full === d.depth ? (STRENGTHS[strength].d ? "Scanned — deepening…" : "Done") : "Thinking… d" + d.depth + "/" + DEPTH);
    renderBest(); renderEval(); drawArrows();
  });

  // score from the point of view of the side to move
  const mateCp = (m) => (m > 0 ? 1 : -1) * (3000 - Math.min(Math.abs(m), 100));
  const moverScore = (d) => (chess.turn() === "w" ? 1 : -1) * (d.mate !== null ? mateCp(d.mate) : d.cp);

  // Rank all legal moves, then pick one per tier by how much worse than the best they are (centipawns)
  function classify(set, deep) {
    const lines = Object.keys(set).map(Number).sort((a, b) => a - b).map((k) => set[k]);
    if (!lines.length) return [];
    const top = moverScore(lines[0]);
    let all = lines.map((d) => ({ d, loss: Math.max(0, top - moverScore(d)) }));
    if (deep && deep[1]) { // swap in the deeper, more accurate scores for the top moves
      const dl = Object.keys(deep).map(Number).sort((a, b) => a - b).map((k) => deep[k]);
      const dtop = moverScore(dl[0]);
      const dEntries = dl.map((d) => ({ d, loss: Math.max(0, dtop - moverScore(d)) }));
      const seen = new Set(dl.map((d) => d.pv[0]));
      all = [...dEntries, ...all.filter((x) => !seen.has(x.d.pv[0]))];
    }
    const used = new Set([0]);
    const out = [{ tier: TIERS[0], ...all[0] }];
    const bands = [[5, 90, 40], [90, 220, 130], [220, 600, 300]]; // [min, max, target] loss
    for (let t = 1; t < 4; t++) {
      const [lo, hi, target] = bands[t - 1];
      let pool = all.map((x, i) => [x, i]).filter(([x, i]) => !used.has(i) && x.loss >= lo && x.loss <= hi);
      if (!pool.length) pool = all.map((x, i) => [x, i]).filter(([x, i]) => !used.has(i));
      if (!pool.length) break;
      pool.sort((a, b) => Math.abs(a[0].loss - target) - Math.abs(b[0].loss - target));
      used.add(pool[0][1]);
      out.push({ tier: TIERS[t], ...pool[0][0] });
    }
    // keep tiers in order of badness (Good < Average < Mistake)
    const rest = out.slice(1).sort((a, b) => a.loss - b.loss);
    rest.forEach((x, i) => { x.tier = TIERS[i + 1]; });
    return [out[0], ...rest];
  }

  function toSan(fen, ucis, n) {
    const g = new Chess(fen), out = [];
    for (const u of ucis.slice(0, n)) {
      try { out.push(g.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }).san); } catch (e) { break; }
    }
    return out;
  }
  const fmtEval = (d) => d.mate !== null ? (d.mate > 0 ? "#" + d.mate : "#-" + Math.abs(d.mate)) : (d.cp > 0 ? "+" : "") + (d.cp / 100).toFixed(2);
  const isNeg = (d) => d.mate !== null ? d.mate < 0 : d.cp < 0;

  const fmtLoss = (l) => l >= 1000 ? "-10+" : l < 5 ? "best" : "-" + (l / 100).toFixed(2);

  function renderBest() {
    const box = $("#best"); box.innerHTML = "";
    if (chess.isGameOver()) { box.innerHTML = '<div class="muted">No moves — game finished.</div>'; return; }
    if (!picks.length) {
      for (const t of TIERS) {
        const row = document.createElement("div"); row.className = "bestRow";
        row.innerHTML = `<div class="tag" style="background:rgb(${t.color})">${t.label}</div><div class="bestMain"><div class="san">…</div></div>`;
        box.appendChild(row);
      }
      return;
    }
    for (const p of picks) {
      const sans = toSan(curFen, p.d.pv, 5);
      const row = document.createElement("div"); row.className = "bestRow";
      row.innerHTML = `<div class="tag" style="background:rgb(${p.tier.color})">${p.tier.label}</div>
        <div class="bestMain"><div class="san">${sans[0] || ""}</div><div class="pv">${sans.slice(1).join(" ")}</div></div>
        <div><div class="ev ${isNeg(p.d) ? "neg" : ""}">${fmtEval(p.d)}</div><div class="dp">${fmtLoss(p.loss)}</div></div>`;
      box.appendChild(row);
    }
  }

  function renderEval() {
    const d = (deepInfo && deepInfo[1]) || info[1]; let f = 0.5, txt = "0.0";
    if (d) { f = d.mate !== null ? (d.mate > 0 ? 1 : 0) : 1 / (1 + Math.exp(-d.cp / 400)); txt = fmtEval(d).replace("+", ""); }
    const w = $("#evalWhite"), t = $("#evalText");
    w.style.height = f * 100 + "%";
    if (orient === "w") { w.style.bottom = "0"; w.style.top = "auto"; t.style.top = "auto"; t.style.bottom = "4px"; t.style.color = "#222"; }
    else { w.style.top = "0"; w.style.bottom = "auto"; t.style.bottom = "auto"; t.style.top = "4px"; t.style.color = "#222"; }
    t.textContent = txt;
  }

  function drawArrows() {
    const svg = $("#arrows"); svg.innerHTML = "";
    if (!arrowsOn || chess.isGameOver() || !picks.length) return;
    for (const p of [...picks].reverse()) { // worst first so the best arrow ends up on top
      const col = `rgba(${p.tier.color},.8)`;
      const u = p.d.pv[0];
      const pt = (sq) => { const f = FILES.indexOf(sq[0]), rk = +sq[1] - 1; return [(orient === "w" ? f : 7 - f) * 100 + 50, (orient === "w" ? 7 - rk : rk) * 100 + 50]; };
      const [x1, y1] = pt(u.slice(0, 2)), [x2, y2] = pt(u.slice(2, 4));
      const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy), ux = dx / len, uy = dy / len;
      const head = 34, w = 11, ex = x2 - ux * head, ey = y2 - uy * head;
      const ns = "http://www.w3.org/2000/svg";
      const line = document.createElementNS(ns, "line");
      line.setAttribute("x1", x1 + ux * 10); line.setAttribute("y1", y1 + uy * 10); line.setAttribute("x2", ex); line.setAttribute("y2", ey);
      line.setAttribute("stroke", col); line.setAttribute("stroke-width", w * 1.4); line.setAttribute("stroke-linecap", "round");
      const poly = document.createElementNS(ns, "polygon");
      poly.setAttribute("points", `${x2},${y2} ${ex - uy * 24},${ey + ux * 24} ${ex + uy * 24},${ey - ux * 24}`);
      poly.setAttribute("fill", col);
      svg.appendChild(line); svg.appendChild(poly);
    }
  }

  // ---------- buttons ----------
  function flip() { orient = orient === "w" ? "b" : "w"; updateTurn(); render(); renderEval(); }
  function undo() {
    if (pendingPromo) { cancelPromo(); return; }
    if (!chess.undo()) return;
    const h = chess.history({ verbose: true }); const m = h[h.length - 1];
    last = m ? { from: m.from, to: m.to } : null; clearSel(); afterChange();
  }
  function newGame() { chess.reset(); last = null; clearSel(); $("#promo").classList.add("hidden"); pendingPromo = null; afterChange(); }
  function toggleArrows() { arrowsOn = !arrowsOn; $("#arrowBtn").classList.toggle("on", arrowsOn); drawArrows(); }

  $("#flipBtn").onclick = flip; $("#undoBtn").onclick = undo; $("#newBtn").onclick = newGame; $("#arrowBtn").onclick = toggleArrows;
  $("#arrowBtn").classList.add("on");
  window.addEventListener("keydown", (e) => {
    const k = e.key.toLowerCase();
    if (k === "f") flip(); else if (k === "arrowleft" || k === "z") undo(); else if (k === "n") newGame(); else if (k === "a") toggleArrows();
  });

  function setStrength() {
    const S = STRENGTHS[strength];
    $("#strBtn").textContent = "⚙ " + S.n;
    $("#depthLabel").textContent = S.d ? "depth " + DEPTH + " → " + S.d : "depth " + DEPTH;
  }
  $("#strBtn").onclick = () => { strength = (strength + 1) % STRENGTHS.length; setStrength(); analyze(); };
  setStrength();
  afterChange();
})();
