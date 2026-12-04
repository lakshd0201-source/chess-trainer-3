// Stockfish (WASM) in a Web Worker. Exposes the same window.api the desktop app used.
(() => {
  const listeners = [];
  const emit = (d) => listeners.forEach((cb) => cb(d));
  let worker = null, ready = false, searching = false, queued = null, cur = null, turn = "w";

  const send = (c) => { try { worker.postMessage(c); } catch (e) {} };
  function start(req) {
    cur = req; turn = req.fen.split(" ")[1] || "w"; searching = true;
    send("setoption name MultiPV value " + (req.lines || 2));
    send("position fen " + req.fen);
    send("go depth " + (req.depth || 13) + (req.movetime ? " movetime " + req.movetime : ""));
  }
  function handle(line) {
    if (line === "readyok") {
      ready = true; emit({ type: "ready" });
      if (queued) { const q = queued; queued = null; start(q); }
    } else if (line.startsWith("bestmove")) {
      searching = false;
      if (queued) { const q = queued; queued = null; start(q); }
      else if (cur) emit({ type: "done", fen: cur.fen, tag: cur.tag });
    } else if (searching && !queued && line.startsWith("info") && line.includes(" pv ")) {
      if (/ (lowerbound|upperbound)/.test(line)) return; // partial scores, ignore
      const depth = +(line.match(/ depth (\d+)/) || [])[1];
      const multipv = +(line.match(/ multipv (\d+)/) || [, 1])[1];
      const cp = line.match(/ score cp (-?\d+)/), mate = line.match(/ score mate (-?\d+)/);
      const pv = line.split(" pv ")[1].trim().split(" ");
      const sign = turn === "w" ? 1 : -1; // White's point of view
      emit({ type: "info", fen: cur.fen, tag: cur.tag, depth, multipv, pv, cp: cp ? sign * +cp[1] : null, mate: mate ? sign * +mate[1] : null });
    }
  }
  function boot() {
    try {
      worker = new Worker("engine/stockfish-19-lite-single.js");
    } catch (e) { setTimeout(() => emit({ type: "error", text: String(e) }), 0); return; }
    worker.onmessage = (e) => {
      const line = (typeof e.data === "string" ? e.data : (e.data && e.data.data) || "").trim();
      if (line) handle(line);
    };
    worker.onerror = (e) => { ready = false; emit({ type: "error", text: (e && e.message) || "engine crashed" }); };
    send("uci"); send("setoption name Hash value 64"); send("isready");
  }
  boot();

  window.api = {
    analyze(req) {
      if (!worker) return;
      if (!ready) { queued = req; return; }
      if (searching) { queued = req; send("stop"); return; }
      start(req);
    },
    stop() { queued = null; if (searching) send("stop"); },
    onInfo(cb) { listeners.push(cb); }
  };
})();
