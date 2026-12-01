(() => {
  "use strict";

  const STORAGE_KEY = "cluesheet:v1";
  const MAX_QUICK_TAG = 12;

  const CLASSIC = [
    { name: "Suspects", cards: ["Green", "Mustard", "Orchid", "Peacock", "Plum", "Scarlet"] },
    { name: "Weapons", cards: ["Candlestick", "Dagger", "Lead Pipe", "Revolver", "Rope", "Wrench"] },
    { name: "Rooms", cards: ["Ballroom", "Billiard Room", "Conservatory", "Dining Room", "Hall", "Kitchen", "Library", "Lounge", "Study"] },
  ];

  const MARK_SYMBOL = { has: "✓", no: "✗", maybe: "?" };

  // ---------- helpers ----------
  const $ = (sel) => document.querySelector(sel);
  const uid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-3);
  const el = (tag, props = {}, ...children) => {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
      if (k === "class") node.className = v;
      else if (k === "dataset") Object.assign(node.dataset, v);
      else if (k.startsWith("on")) node.addEventListener(k.slice(2), v);
      else if (v !== undefined && v !== null && v !== false) node.setAttribute(k, v === true ? "" : v);
    }
    for (const c of children) if (c != null) node.append(c);
    return node;
  };

  // ---------- state ----------
  function classicCategories() {
    return CLASSIC.map((c) => ({
      id: uid(),
      name: c.name,
      cards: c.cards.map((name) => ({ id: uid(), name })),
    }));
  }

  function defaultState() {
    return {
      version: 1,
      theme: "auto",
      players: ["Me", "Player 2", "Player 3", "Player 4"].map((name) => ({ id: uid(), name })),
      categories: classicCategories(),
      cells: {},      // "cardId|playerId" -> { mark, tags: [] }
      rowStatus: {},  // cardId -> "eliminated" | "suspect"
    };
  }

  function isValidState(s) {
    return s && typeof s === "object" &&
      Array.isArray(s.players) && s.players.every((p) => p && typeof p.id === "string" && typeof p.name === "string") &&
      Array.isArray(s.categories) && s.categories.every((c) =>
        c && typeof c.name === "string" && Array.isArray(c.cards) &&
        c.cards.every((k) => k && typeof k.id === "string" && typeof k.name === "string"));
  }

  function normalize(s) {
    const d = defaultState();
    return {
      version: 1,
      theme: ["auto", "light", "dark"].includes(s.theme) ? s.theme : "auto",
      players: s.players,
      categories: s.categories.map((c) => ({ id: c.id || uid(), name: c.name, cards: c.cards })),
      cells: s.cells && typeof s.cells === "object" ? s.cells : d.cells,
      rowStatus: s.rowStatus && typeof s.rowStatus === "object" ? s.rowStatus : d.rowStatus,
    };
  }

  function load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (isValidState(parsed)) return normalize(parsed);
      }
    } catch (e) { /* fall through */ }
    return defaultState();
  }

  let state = load();
  let saveTimer = null;
  function save() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(saveNow, 150);
  }
  function saveNow() {
    clearTimeout(saveTimer);
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (e) { /* storage full / disabled */ }
  }
  window.addEventListener("pagehide", saveNow);
  document.addEventListener("visibilitychange", () => { if (document.hidden) saveNow(); });

  const cellKey = (cardId, playerId) => `${cardId}|${playerId}`;
  const getCell = (key) => state.cells[key] || { mark: "", tags: [] };
  function setCell(key, cell) {
    if (!cell.mark && (!cell.tags || cell.tags.length === 0)) delete state.cells[key];
    else state.cells[key] = { mark: cell.mark || "", tags: [...(cell.tags || [])].sort((a, b) => a - b) };
    save();
  }

  function findCard(cardId) {
    for (const c of state.categories) {
      const card = c.cards.find((k) => k.id === cardId);
      if (card) return card;
    }
    return null;
  }

  function effectiveRowStatus(cardId) {
    const manual = state.rowStatus[cardId];
    if (manual) return manual;
    const someoneHas = state.players.some((p) => getCell(cellKey(cardId, p.id)).mark === "has");
    return someoneHas ? "eliminated" : "";
  }

  // ---------- theme ----------
  const darkQuery = window.matchMedia("(prefers-color-scheme: dark)");
  function applyTheme() {
    const dark = state.theme === "dark" || (state.theme === "auto" && darkQuery.matches);
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", dark ? "#1c1c1e" : "#7a1f2b");
  }
  darkQuery.addEventListener("change", applyTheme);

  // ---------- sheet rendering ----------
  const sheet = $("#sheet");

  function renderCellContent(btn, cell) {
    btn.className = "cell" + (cell.mark ? " " + cell.mark : "") + (!cell.mark && cell.tags.length ? " tags-only" : "");
    btn.textContent = "";
    if (cell.mark) btn.append(MARK_SYMBOL[cell.mark]);
    if (cell.tags.length) btn.append(el("span", { class: "tags" }, cell.tags.join(",")));
    const label = [cell.mark ? { has: "has it", no: "doesn't have it", maybe: "maybe" }[cell.mark] : "blank"];
    if (cell.tags.length) label.push("numbers " + cell.tags.join(", "));
    btn.setAttribute("aria-label", `${btn.dataset.card} – ${btn.dataset.player}: ${label.join(", ")}`);
  }

  function renderSheet() {
    sheet.textContent = "";
    const head = el("tr", {}, el("th", { class: "name-col corner", scope: "col" }, "Card"));
    for (const p of state.players) head.append(el("th", { scope: "col", title: p.name }, p.name));
    sheet.append(el("thead", {}, head));

    const body = el("tbody");
    for (const cat of state.categories) {
      body.append(el("tr", { class: "cat-row" },
        el("th", { class: "name-col", scope: "rowgroup" }, cat.name),
        el("th", { colspan: Math.max(1, state.players.length) })));

      for (const card of cat.cards) {
        const status = effectiveRowStatus(card.id);
        const tr = el("tr", { class: status, dataset: { cardId: card.id } });
        tr.append(el("th", { class: "name-col", scope: "row" },
          el("button", { type: "button", class: "card-name", title: card.name, dataset: { rowToggle: card.id } }, card.name)));
        for (const p of state.players) {
          const btn = el("button", {
            type: "button",
            dataset: { key: cellKey(card.id, p.id), card: card.name, player: p.name },
          });
          renderCellContent(btn, getCell(btn.dataset.key));
          tr.append(el("td", {}, btn));
        }
        body.append(tr);
      }
    }
    sheet.append(body);
  }

  function refreshRow(cardId) {
    const tr = sheet.querySelector(`tr[data-card-id="${CSS.escape(cardId)}"]`);
    if (tr) tr.className = effectiveRowStatus(cardId);
  }

  sheet.addEventListener("click", (e) => {
    const rowBtn = e.target.closest("[data-row-toggle]");
    if (rowBtn) {
      const id = rowBtn.dataset.rowToggle;
      const order = ["", "eliminated", "suspect"];
      const next = order[(order.indexOf(state.rowStatus[id] || "") + 1) % order.length];
      if (next) state.rowStatus[id] = next; else delete state.rowStatus[id];
      save();
      refreshRow(id);
      return;
    }
    const cellBtn = e.target.closest("button.cell");
    if (cellBtn) openPicker(cellBtn);
  });

  // ---------- picker ----------
  const picker = $("#picker");
  const tagGrid = $("#tag-grid");
  const tagInput = $("#tag-input");
  let pickerBtn = null;

  function openPicker(btn) {
    pickerBtn = btn;
    const title = $("#picker-title");
    title.textContent = btn.dataset.card;
    title.append(el("small", {}, btn.dataset.player));
    tagInput.value = "";
    renderPicker();
    picker.showModal();
  }

  function renderPicker() {
    const cell = getCell(pickerBtn.dataset.key);
    picker.querySelectorAll(".mark-btn").forEach((b) =>
      b.classList.toggle("active", b.dataset.mark === cell.mark));
    const nums = new Set(Array.from({ length: MAX_QUICK_TAG }, (_, i) => i + 1));
    cell.tags.forEach((t) => nums.add(t));
    tagGrid.textContent = "";
    [...nums].sort((a, b) => a - b).forEach((n) => {
      tagGrid.append(el("button", {
        type: "button",
        class: "tag-btn" + (cell.tags.includes(n) ? " active" : ""),
        dataset: { tag: n },
        "aria-pressed": cell.tags.includes(n) ? "true" : "false",
      }, String(n)));
    });
  }

  function updatePickerCell(mutator) {
    const key = pickerBtn.dataset.key;
    const cell = getCell(key);
    const next = { mark: cell.mark, tags: [...cell.tags] };
    mutator(next);
    setCell(key, next);
    renderCellContent(pickerBtn, getCell(key));
    refreshRow(key.split("|")[0]);
    renderPicker();
  }

  picker.querySelector(".mark-row").addEventListener("click", (e) => {
    const b = e.target.closest("[data-mark]");
    if (!b) return;
    updatePickerCell((c) => { c.mark = b.dataset.mark; });
  });

  tagGrid.addEventListener("click", (e) => {
    const b = e.target.closest("[data-tag]");
    if (!b) return;
    const n = Number(b.dataset.tag);
    updatePickerCell((c) => {
      c.tags = c.tags.includes(n) ? c.tags.filter((t) => t !== n) : [...c.tags, n];
    });
  });

  function addCustomTag() {
    const n = parseInt(tagInput.value, 10);
    if (!Number.isFinite(n) || n < 1 || n > 999) return;
    updatePickerCell((c) => { if (!c.tags.includes(n)) c.tags.push(n); });
    tagInput.value = "";
  }
  $("#tag-add").addEventListener("click", addCustomTag);
  tagInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") { e.preventDefault(); addCustomTag(); }
  });
  $("#tag-clear").addEventListener("click", () => updatePickerCell((c) => { c.tags = []; }));

  picker.addEventListener("close", () => { if (pickerBtn) pickerBtn.focus({ preventScroll: true }); pickerBtn = null; });

  // Close dialogs when tapping the backdrop
  for (const d of document.querySelectorAll("dialog")) {
    d.addEventListener("click", (e) => { if (e.target === d) d.close(); });
  }

  // ---------- new game ----------
  $("#btn-new").addEventListener("click", () => {
    if (!confirm("Start a new game? All marks and numbers will be cleared. Players and cards are kept.")) return;
    state.cells = {};
    state.rowStatus = {};
    saveNow();
    renderSheet();
  });

  // ---------- settings ----------
  const settings = $("#settings");
  const playerList = $("#player-list");
  const catEditor = $("#category-editor");

  function pruneOrphans() {
    const cardIds = new Set(state.categories.flatMap((c) => c.cards.map((k) => k.id)));
    const playerIds = new Set(state.players.map((p) => p.id));
    for (const key of Object.keys(state.cells)) {
      const [c, p] = key.split("|");
      if (!cardIds.has(c) || !playerIds.has(p)) delete state.cells[key];
    }
    for (const id of Object.keys(state.rowStatus)) if (!cardIds.has(id)) delete state.rowStatus[id];
  }

  function changed({ rerenderSettings = true } = {}) {
    pruneOrphans();
    save();
    renderSheet();
    if (rerenderSettings) renderSettings();
  }

  function renderSettings() {
    playerList.textContent = "";
    state.players.forEach((p, i) => {
      playerList.append(el("li", {},
        el("input", {
          type: "text", value: p.name, "aria-label": `Player ${i + 1} name`, maxlength: 24,
          oninput: (e) => { p.name = e.target.value; changed({ rerenderSettings: false }); },
          onblur: (e) => { if (!e.target.value.trim()) { p.name = `Player ${i + 1}`; changed(); } },
        }),
        el("button", {
          type: "button", "aria-label": `Move ${p.name} up`, title: "Move up", disabled: i === 0,
          onclick: () => { [state.players[i - 1], state.players[i]] = [state.players[i], state.players[i - 1]]; changed(); },
        }, "↑"),
        el("button", {
          type: "button", "aria-label": `Remove ${p.name}`, title: "Remove", disabled: state.players.length <= 1,
          onclick: () => {
            if (!confirm(`Remove player "${p.name}" and their marks?`)) return;
            state.players.splice(i, 1); changed();
          },
        }, "✕")));
    });

    catEditor.textContent = "";
    for (const cat of state.categories) {
      catEditor.append(el("h4", {}, cat.name));
      const list = el("ul", { class: "edit-list" });
      cat.cards.forEach((card, i) => {
        list.append(el("li", {},
          el("input", {
            type: "text", value: card.name, "aria-label": `${cat.name} card ${i + 1}`, maxlength: 30,
            oninput: (e) => { card.name = e.target.value; changed({ rerenderSettings: false }); },
            onblur: (e) => { if (!e.target.value.trim()) { card.name = "Unnamed"; changed(); } },
          }),
          el("button", {
            type: "button", "aria-label": `Remove ${card.name}`, title: "Remove",
            onclick: () => {
              if (!confirm(`Remove "${card.name}"?`)) return;
              cat.cards.splice(i, 1); changed();
            },
          }, "✕")));
      });
      catEditor.append(list);
      const input = el("input", { type: "text", placeholder: `Add ${cat.name.toLowerCase().replace(/s$/, "")}…`, maxlength: 30 });
      const add = () => {
        const name = input.value.trim();
        if (!name) return;
        cat.cards.push({ id: uid(), name });
        changed();
        catEditor.querySelector(`[data-add-for="${CSS.escape(cat.id)}"]`)?.focus();
      };
      input.dataset.addFor = cat.id;
      input.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); add(); } });
      catEditor.append(el("div", { class: "add-card" }, input, el("button", { type: "button", onclick: add }, "Add")));
    }

    settings.querySelectorAll('input[name="theme"]').forEach((r) => { r.checked = r.value === state.theme; });
  }

  $("#btn-settings").addEventListener("click", () => {
    renderSettings();
    settings.showModal();
  });

  $("#player-add").addEventListener("click", () => {
    state.players.push({ id: uid(), name: `Player ${state.players.length + 1}` });
    changed();
    const inputs = playerList.querySelectorAll("input");
    inputs[inputs.length - 1]?.select();
  });

  $("#cards-reset").addEventListener("click", () => {
    if (!confirm("Replace all cards with the classic set? Marks on cards will be cleared.")) return;
    state.categories = classicCategories();
    changed();
  });

  settings.addEventListener("change", (e) => {
    if (e.target.name === "theme") {
      state.theme = e.target.value;
      applyTheme();
      save();
    }
  });

  $("#export").addEventListener("click", () => {
    saveNow();
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
    const a = el("a", { href: URL.createObjectURL(blob), download: `cluesheet-${new Date().toISOString().slice(0, 10)}.json` });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  });

  const importFile = $("#import-file");
  $("#import").addEventListener("click", () => importFile.click());
  importFile.addEventListener("change", async () => {
    const file = importFile.files[0];
    importFile.value = "";
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      if (!isValidState(parsed)) throw new Error("bad shape");
      if (!confirm("Replace current sheet with the imported one?")) return;
      state = normalize(parsed);
      saveNow();
      applyTheme();
      renderSheet();
      renderSettings();
    } catch (e) {
      alert("That file doesn't look like a Clue Sheet backup.");
    }
  });

  // Sync across tabs
  window.addEventListener("storage", (e) => {
    if (e.key !== STORAGE_KEY || !e.newValue) return;
    try {
      const parsed = JSON.parse(e.newValue);
      if (!isValidState(parsed)) return;
      state = normalize(parsed);
      applyTheme();
      if (picker.open) picker.close();
      renderSheet();
      if (settings.open) renderSettings();
    } catch (err) { /* ignore */ }
  });

  // ---------- init ----------
  applyTheme();
  renderSheet();

  if ("serviceWorker" in navigator && /^https?:$/.test(location.protocol)) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("sw.js").catch(() => {});
    });
  }
})();
