// 40k Codex — mobile-first, offline-capable reader for Wahapedia 10th-ed data.

const DATA_FILES = [
  "Factions", "Source", "Last_update",
  "Datasheets", "Datasheets_models", "Datasheets_wargear",
  "Datasheets_abilities", "Datasheets_keywords", "Datasheets_unit_composition",
  "Datasheets_models_cost", "Datasheets_options", "Datasheets_leader",
  "Datasheets_stratagems", "Datasheets_detachment_abilities",
  "Abilities", "Stratagems", "Enhancements", "Detachment_abilities",
];

// ---------- CSV parser ----------
// Wahapedia CSVs: pipe-delimited, UTF-8 BOM, trailing pipe (empty last field), no quoting.
function parseCSV(text) {
  if (text.charCodeAt(0) === 0xFEFF) text = text.slice(1);
  const lines = text.split(/\r?\n/).filter(l => l.length > 0);
  if (!lines.length) return [];
  const header = lines[0].split("|").map(s => s.trim()).filter(Boolean);
  const rows = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split("|");
    const row = {};
    for (let j = 0; j < header.length; j++) {
      row[header[j]] = (cols[j] ?? "").trim();
    }
    rows.push(row);
  }
  return rows;
}

// ---------- Data store ----------
const DB = {};
let idx = null;

async function loadAll() {
  const results = await Promise.all(
    DATA_FILES.map(async name => {
      const res = await fetch(`data/${name}.csv`);
      if (!res.ok) return [name, []];
      return [name, parseCSV(await res.text())];
    })
  );
  for (const [name, rows] of results) DB[name] = rows;
  buildIndex();
}

function buildIndex() {
  idx = {
    factionById: new Map(DB.Factions.map(f => [f.id, f])),
    sourceById: new Map(DB.Source.map(s => [s.id, s])),
    datasheetById: new Map(DB.Datasheets.map(d => [d.id, d])),
    datasheetsByFaction: groupBy(DB.Datasheets, "faction_id"),
    modelsByDs: groupBy(DB.Datasheets_models, "datasheet_id"),
    wargearByDs: groupBy(DB.Datasheets_wargear, "datasheet_id"),
    dsAbilitiesByDs: groupBy(DB.Datasheets_abilities, "datasheet_id"),
    keywordsByDs: groupBy(DB.Datasheets_keywords, "datasheet_id"),
    compositionByDs: groupBy(DB.Datasheets_unit_composition, "datasheet_id"),
    costByDs: groupBy(DB.Datasheets_models_cost, "datasheet_id"),
    optionsByDs: groupBy(DB.Datasheets_options, "datasheet_id"),
    stratagemLinksByDs: groupBy(DB.Datasheets_stratagems, "datasheet_id"),
    detAbilityLinksByDs: groupBy(DB.Datasheets_detachment_abilities, "datasheet_id"),
    leadsByAttached: groupBy(DB.Datasheets_leader, "attached_id"),
    leadersByLeader: groupBy(DB.Datasheets_leader, "leader_id"),
    abilityById: new Map(DB.Abilities.map(a => [a.id, a])),
    abilitiesByFaction: groupBy(DB.Abilities, "faction_id"),
    stratagemsByFaction: groupBy(DB.Stratagems, "faction_id"),
    enhancementsByFaction: groupBy(DB.Enhancements, "faction_id"),
    detAbilitiesByFaction: groupBy(DB.Detachment_abilities, "faction_id"),
    detAbilityById: new Map(DB.Detachment_abilities.map(a => [a.id, a])),
  };
}

function groupBy(rows, key) {
  const map = new Map();
  for (const r of rows) {
    const k = r[key];
    if (!map.has(k)) map.set(k, []);
    map.get(k).push(r);
  }
  return map;
}

// ---------- Helpers ----------
const $ = sel => document.querySelector(sel);
const el = (tag, props = {}, children = []) => {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === "class") node.className = v;
    else if (k === "html") node.innerHTML = v;
    else if (k === "text") node.textContent = v;
    else if (k.startsWith("on")) node.addEventListener(k.slice(2), v);
    else if (v !== undefined && v !== null) node.setAttribute(k, v);
  }
  for (const c of [].concat(children)) {
    if (c == null) continue;
    node.appendChild(typeof c === "string" ? document.createTextNode(c) : c);
  }
  return node;
};

function factionIcon(name) {
  // simple first-letter token
  return name.split(/\s+/).map(w => w[0]).join("").slice(0, 3).toUpperCase();
}

// Sort helper for datasheets: non-Legends first, then role, then name
function dsSort(a, b) {
  const al = a.legend && a.legend.length > 20 ? 1 : 0;
  const bl = b.legend && b.legend.length > 20 ? 1 : 0;
  if (al !== bl) return al - bl;
  const ar = (a.role || "ZZZ"), br = (b.role || "ZZZ");
  if (ar !== br) return ar.localeCompare(br);
  return a.name.localeCompare(b.name);
}

// ---------- Routing ----------
const routes = [
  { re: /^#?\/?$/, view: viewHome },
  { re: /^#\/faction\/([^/]+)(?:\/(\w+))?$/, view: (m) => viewFaction(m[1], m[2] || "datasheets") },
  { re: /^#\/datasheet\/([^/]+)$/, view: (m) => viewDatasheet(m[1]) },
  { re: /^#\/detachment\/([^/]+)\/([^/]+)$/, view: (m) => viewDetachment(m[1], m[2]) },
  { re: /^#\/search\/(.+)$/, view: (m) => viewSearch(decodeURIComponent(m[1])) },
];

function navigate(hash) {
  if (location.hash === hash) route();
  else location.hash = hash;
}

function route() {
  const h = location.hash || "#/";
  for (const { re, view } of routes) {
    const m = h.match(re);
    if (m) return view(m);
  }
  viewHome();
}

// ---------- Views ----------
function setTitle(title) { $("#app-title").textContent = title; }
function setBack(hash) {
  const btn = $("#back-btn");
  if (hash === null) { btn.hidden = true; btn.onclick = null; }
  else { btn.hidden = false; btn.onclick = () => navigate(hash); }
}
function render(...nodes) {
  const main = $("#app-main");
  main.replaceChildren(...nodes);
  window.scrollTo(0, 0);
}

function viewHome() {
  setTitle("Factions");
  setBack(null);
  const factions = DB.Factions.slice().sort((a, b) => a.name.localeCompare(b.name));
  const list = el("ul", { class: "list" }, factions.map(f =>
    el("li", { class: "list-item", onclick: () => navigate(`#/faction/${f.id}`) }, [
      el("span", { class: "title", text: f.name }),
      el("span", { class: "chev", text: "›" }),
    ])
  ));
  render(
    el("div", { class: "section-title" }, "Choose a faction"),
    list
  );
}

function viewFaction(factionId, tab) {
  const faction = idx.factionById.get(factionId);
  if (!faction) return viewHome();
  setTitle(faction.name);
  setBack("#/");

  const tabs = el("div", { class: "tabs" }, [
    tabBtn("datasheets", "Datasheets", factionId, tab),
    tabBtn("army", "Army Rules", factionId, tab),
    tabBtn("detachments", "Detachments", factionId, tab),
  ]);

  let body;
  if (tab === "army") body = renderArmyRules(factionId);
  else if (tab === "detachments") body = renderDetachmentList(factionId);
  else body = renderDatasheetList(factionId);

  render(tabs, body);
}

function tabBtn(key, label, factionId, active) {
  return el("a", {
    class: "tab" + (active === key ? " active" : ""),
    href: `#/faction/${factionId}/${key}`,
  }, label);
}

function renderDatasheetList(factionId) {
  const sheets = (idx.datasheetsByFaction.get(factionId) || []).slice().sort(dsSort);
  if (!sheets.length) return el("div", { class: "empty" }, "No datasheets.");
  // group by role
  const byRole = groupBy(sheets, "role");
  const frag = document.createDocumentFragment();
  const order = ["Epic Hero", "Characters", "Battleline", "Infantry", "Mounted",
    "Vehicle", "Monster", "Dedicated Transports", "Fortifications", "Allied Units", "Other", ""];
  const roles = [...byRole.keys()].sort((a, b) => {
    const ai = order.indexOf(a), bi = order.indexOf(b);
    return (ai === -1 ? 99 : ai) - (bi === -1 ? 99 : bi);
  });
  for (const role of roles) {
    frag.appendChild(el("div", { class: "section-title" }, role || "Other"));
    const list = el("ul", { class: "list" }, byRole.get(role).map(ds => {
      const cost = idx.costByDs.get(ds.id) || [];
      const minCost = cost.length ? Math.min(...cost.map(c => +c.cost).filter(n => !isNaN(n))) : null;
      const meta = minCost ? `${minCost} pts` : "";
      return el("li", { class: "list-item", onclick: () => navigate(`#/datasheet/${ds.id}`) }, [
        el("span", { class: "title", text: ds.name + (isLegend(ds) ? "  (Legends)" : "") }),
        el("span", { class: "meta", text: meta }),
        el("span", { class: "chev", text: "›" }),
      ]);
    }));
    frag.appendChild(list);
  }
  return frag;
}

function isLegend(ds) {
  return ds.legend && ds.legend.toLowerCase().includes("legends");
}

function renderArmyRules(factionId) {
  const abilities = (idx.abilitiesByFaction.get(factionId) || []);
  if (!abilities.length) return el("div", { class: "empty" }, "No army rules recorded.");
  const frag = document.createDocumentFragment();
  frag.appendChild(el("div", { class: "section-title" }, "Army rules & abilities"));
  for (const a of abilities) {
    frag.appendChild(el("div", { class: "card" }, [
      el("h3", {}, a.name),
      a.legend ? el("div", { class: "legend", html: a.legend }) : null,
      el("div", { class: "desc", html: a.description }),
    ]));
  }
  return frag;
}

function renderDetachmentList(factionId) {
  const dets = idx.detAbilitiesByFaction.get(factionId) || [];
  if (!dets.length) return el("div", { class: "empty" }, "No detachments listed.");
  // One row per detachment_id
  const byDet = new Map();
  for (const d of dets) {
    if (!d.detachment_id) continue;
    if (!byDet.has(d.detachment_id)) byDet.set(d.detachment_id, { id: d.detachment_id, name: d.detachment || "Detachment", rules: [] });
    byDet.get(d.detachment_id).rules.push(d);
  }
  const list = el("ul", { class: "list" }, [...byDet.values()].sort((a, b) => a.name.localeCompare(b.name)).map(det =>
    el("li", { class: "list-item", onclick: () => navigate(`#/detachment/${factionId}/${det.id}`) }, [
      el("span", { class: "title", text: det.name }),
      el("span", { class: "chev", text: "›" }),
    ])
  ));
  return el("div", {}, [
    el("div", { class: "section-title" }, "Detachments"),
    list,
  ]);
}

function viewDetachment(factionId, detachmentId) {
  const faction = idx.factionById.get(factionId);
  const rules = (idx.detAbilitiesByFaction.get(factionId) || []).filter(r => r.detachment_id === detachmentId);
  const detName = rules[0]?.detachment || "Detachment";
  setTitle(detName);
  setBack(`#/faction/${factionId}/detachments`);

  const frag = document.createDocumentFragment();

  frag.appendChild(el("div", { class: "ds-header" }, [
    el("div", { class: "name", text: detName }),
    el("div", { class: "faction", text: faction?.name || "" }),
  ]));

  // Detachment rule(s)
  frag.appendChild(el("div", { class: "section-title" }, "Detachment rule"));
  for (const r of rules) {
    frag.appendChild(el("div", { class: "card" }, [
      el("h3", {}, r.name),
      r.legend ? el("div", { class: "legend", html: r.legend }) : null,
      el("div", { class: "desc", html: r.description }),
    ]));
  }

  // Enhancements
  const enhs = (idx.enhancementsByFaction.get(factionId) || []).filter(e => e.detachment_id === detachmentId);
  if (enhs.length) {
    frag.appendChild(el("div", { class: "section-title" }, "Enhancements"));
    for (const e of enhs) {
      frag.appendChild(el("div", { class: "card" }, [
        el("h3", {}, [e.name, " ", el("span", { class: "badge accent" }, `${e.cost} pts`)]),
        e.legend ? el("div", { class: "legend", html: e.legend }) : null,
        el("div", { class: "desc", html: e.description }),
      ]));
    }
  }

  // Stratagems
  const strats = (idx.stratagemsByFaction.get(factionId) || []).filter(s => s.detachment_id === detachmentId);
  if (strats.length) {
    frag.appendChild(el("div", { class: "section-title" }, "Stratagems"));
    for (const s of strats) {
      frag.appendChild(renderStratagem(s));
    }
  }

  render(frag);
}

function renderStratagem(s) {
  const header = [s.name];
  if (s.cp_cost) header.push(" ", el("span", { class: "badge cp", text: `${s.cp_cost} CP` }));
  return el("div", { class: "card" }, [
    el("h3", {}, header),
    el("div", { class: "flags" }, [
      s.phase ? el("span", { class: "badge", text: s.phase }) : null,
      s.turn ? el("span", { class: "badge", text: s.turn }) : null,
      s.type ? el("span", { class: "badge", text: s.type }) : null,
    ]),
    el("div", { class: "desc", html: s.description }),
  ]);
}

// ---------- Datasheet view ----------
function viewDatasheet(dsId) {
  const ds = idx.datasheetById.get(dsId);
  if (!ds) return viewHome();
  const faction = idx.factionById.get(ds.faction_id);
  setTitle(ds.name);
  setBack(`#/faction/${ds.faction_id}/datasheets`);

  const frag = document.createDocumentFragment();

  // Header
  const flags = [];
  if (isLegend(ds)) flags.push(el("span", { class: "badge", text: "Legends" }));
  if (ds.role) flags.push(el("span", { class: "badge", text: ds.role }));
  flags.push(el("a", { class: "badge accent", href: `#/faction/${ds.faction_id}`, text: faction?.name || "" }));
  frag.appendChild(el("div", { class: "ds-header" }, [
    el("div", { class: "name", text: ds.name }),
    el("div", { class: "flags" }, flags),
  ]));

  // Stats (one grid per model line)
  const models = idx.modelsByDs.get(ds.id) || [];
  for (const m of models) {
    const stats = el("div", { class: "stat-grid" }, [
      stat("M", m.M), stat("T", m.T), stat("SV", m.Sv),
      stat("W", m.W), stat("LD", m.Ld), stat("OC", m.OC),
    ]);
    const block = el("div", { class: "model-block" }, [
      models.length > 1 ? el("div", { class: "model-name", text: m.name }) : null,
      stats,
      m.inv_sv && m.inv_sv !== "0" ? el("div", { class: "legend", text: `Invulnerable save: ${m.inv_sv}+${m.inv_sv_descr ? " — " + m.inv_sv_descr : ""}` }) : null,
    ]);
    frag.appendChild(block);
  }

  // Keywords
  const kws = idx.keywordsByDs.get(ds.id) || [];
  const unitKws = kws.filter(k => k.is_faction_keyword !== "true");
  const factionKws = kws.filter(k => k.is_faction_keyword === "true");
  const uniqKws = [...new Set(unitKws.map(k => k.keyword))];
  const uniqFkws = [...new Set(factionKws.map(k => k.keyword))];
  if (uniqKws.length || uniqFkws.length) {
    frag.appendChild(el("div", { class: "section-title" }, "Keywords"));
    frag.appendChild(el("div", { class: "kw-list" },
      uniqKws.map(k => el("span", { class: "badge", text: k }))
    ));
    if (uniqFkws.length) {
      frag.appendChild(el("div", { class: "kw-list" },
        uniqFkws.map(k => el("span", { class: "badge accent", text: k }))
      ));
    }
  }

  // Damaged
  if (ds.damaged_description) {
    frag.appendChild(el("div", { class: "section-title" }, "Damaged"));
    frag.appendChild(el("div", { class: "card" }, [
      ds.damaged_w ? el("h4", {}, `Damaged: 1-${ds.damaged_w} wounds remaining`) : null,
      el("div", { class: "desc", html: ds.damaged_description }),
    ]));
  }

  // Abilities (inline + referenced from Abilities.csv)
  const dsAbs = idx.dsAbilitiesByDs.get(ds.id) || [];
  if (dsAbs.length) {
    // group by type: "Core", "Faction", "Damaged", "Primarch", "" (unit-specific)
    const byType = groupBy(dsAbs, "type");
    frag.appendChild(el("div", { class: "section-title" }, "Abilities"));
    const typeOrder = ["", "Unit", "Faction", "Core", "Primarch", "Damaged", "Other"];
    const presentTypes = [...byType.keys()].sort((a, b) => {
      const ai = typeOrder.indexOf(a), bi = typeOrder.indexOf(b);
      return (ai === -1 ? 99 : ai) - (bi === -1 ? 99 : bi);
    });
    for (const t of presentTypes) {
      if (t) frag.appendChild(el("h4", { style: "color: var(--fg-dim); margin: 10px 0 4px;" }, t));
      const card = el("div", { class: "card" });
      for (const a of byType.get(t)) {
        const name = a.name || (a.ability_id && idx.abilityById.get(a.ability_id)?.name) || "";
        const desc = a.description || (a.ability_id && idx.abilityById.get(a.ability_id)?.description) || "";
        card.appendChild(el("div", { class: "abil" }, [
          name ? el("div", { class: "abil-name", text: name + (a.parameter ? ` (${a.parameter})` : "") }) : null,
          desc ? el("div", { class: "abil-desc", html: desc }) : null,
        ]));
      }
      frag.appendChild(card);
    }
  }

  // Wargear - grouped by type (Ranged/Melee), then by line (weapon group)
  const wargear = idx.wargearByDs.get(ds.id) || [];
  const ranged = wargear.filter(w => (w.type || "").toLowerCase().includes("ranged") || (w.range && w.range !== "Melee"));
  const melee = wargear.filter(w => (w.type || "").toLowerCase().includes("melee") || w.range === "Melee");
  if (ranged.length) frag.appendChild(renderWeaponTable("Ranged Weapons", ranged, true));
  if (melee.length) frag.appendChild(renderWeaponTable("Melee Weapons", melee, false));

  // Wargear options
  const opts = idx.optionsByDs.get(ds.id) || [];
  if (opts.length) {
    frag.appendChild(el("div", { class: "section-title" }, "Wargear options"));
    const card = el("div", { class: "card" });
    for (const o of opts) {
      card.appendChild(el("div", { class: "desc", html: (o.button ? `<b>${o.button}:</b> ` : "") + o.description, style: "margin-bottom: 6px;" }));
    }
    frag.appendChild(card);
  }

  // Unit composition
  const comp = idx.compositionByDs.get(ds.id) || [];
  if (comp.length) {
    frag.appendChild(el("div", { class: "section-title" }, "Unit composition"));
    const card = el("div", { class: "card" });
    for (const c of comp) {
      card.appendChild(el("div", { class: "desc", html: c.description, style: "margin-bottom: 4px;" }));
    }
    frag.appendChild(card);
  }

  // Leaders: if this unit can be led
  const leadBy = idx.leadsByAttached.get(ds.id) || [];
  if (leadBy.length) {
    frag.appendChild(el("div", { class: "section-title" }, "Led by"));
    const list = el("ul", { class: "list" });
    for (const l of leadBy) {
      const leader = idx.datasheetById.get(l.leader_id);
      if (!leader) continue;
      list.appendChild(el("li", { class: "list-item", onclick: () => navigate(`#/datasheet/${leader.id}`) }, [
        el("span", { class: "title", text: leader.name }),
        el("span", { class: "chev", text: "›" }),
      ]));
    }
    frag.appendChild(list);
  }

  // If this is a character who leads other units
  const leadsOther = idx.leadersByLeader.get(ds.id) || [];
  if (leadsOther.length) {
    frag.appendChild(el("div", { class: "section-title" }, "Can lead"));
    const list = el("ul", { class: "list" });
    for (const l of leadsOther) {
      const attached = idx.datasheetById.get(l.attached_id);
      if (!attached) continue;
      list.appendChild(el("li", { class: "list-item", onclick: () => navigate(`#/datasheet/${attached.id}`) }, [
        el("span", { class: "title", text: attached.name }),
        el("span", { class: "chev", text: "›" }),
      ]));
    }
    frag.appendChild(list);
  }

  // Points
  const costs = idx.costByDs.get(ds.id) || [];
  if (costs.length) {
    frag.appendChild(el("div", { class: "section-title" }, "Points"));
    const grid = el("div", { class: "card" });
    const pg = el("div", { class: "points-grid" });
    for (const c of costs) {
      pg.appendChild(el("div", {}, c.description || "—"));
      pg.appendChild(el("div", { class: "pts", text: `${c.cost} pts` }));
    }
    grid.appendChild(pg);
    frag.appendChild(grid);
  }

  // Loadout (free-text default loadout)
  if (ds.loadout) {
    frag.appendChild(el("div", { class: "section-title" }, "Loadout"));
    frag.appendChild(el("div", { class: "card desc", html: ds.loadout }));
  }

  // Fluff
  if (ds.legend && ds.legend.length > 20) {
    frag.appendChild(el("div", { class: "section-title" }, "Lore"));
    frag.appendChild(el("div", { class: "card legend", html: ds.legend }));
  }

  render(frag);
}

function stat(k, v) {
  return el("div", { class: "stat" }, [
    el("div", { class: "k", text: k }),
    el("div", { class: "v", text: v || "–" }),
  ]);
}

function renderWeaponTable(title, rows, ranged) {
  // Group by `line` (same weapon with multiple profiles)
  const groups = new Map();
  for (const r of rows) {
    const key = r.line || r.name;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(r);
  }
  const thead = ranged
    ? `<tr><th>Weapon</th><th>Range</th><th>A</th><th>BS</th><th>S</th><th>AP</th><th>D</th></tr>`
    : `<tr><th>Weapon</th><th>A</th><th>WS</th><th>S</th><th>AP</th><th>D</th></tr>`;
  const tbl = el("table", { class: "weapons-table" });
  tbl.innerHTML = `<thead>${thead}</thead>`;
  const tbody = el("tbody");
  for (const group of groups.values()) {
    for (let i = 0; i < group.length; i++) {
      const w = group[i];
      const nameCell = el("td", {}, [
        el("div", {}, w.name + (w.dice && w.dice !== "0" ? ` (${w.dice})` : "")),
        w.description ? el("span", { class: "wabilities", html: "[" + w.description + "]" }) : null,
        w.type && w.type !== "Ranged" && w.type !== "Melee" ? el("span", { class: "wtype", text: w.type }) : null,
      ]);
      const tr = el("tr");
      tr.appendChild(nameCell);
      if (ranged) {
        tr.appendChild(el("td", { text: w.range || "—" }));
        tr.appendChild(el("td", { text: w.A || "—" }));
        tr.appendChild(el("td", { text: w.BS_WS || "—" }));
        tr.appendChild(el("td", { text: w.S || "—" }));
        tr.appendChild(el("td", { text: w.AP || "—" }));
        tr.appendChild(el("td", { text: w.D || "—" }));
      } else {
        tr.appendChild(el("td", { text: w.A || "—" }));
        tr.appendChild(el("td", { text: w.BS_WS || "—" }));
        tr.appendChild(el("td", { text: w.S || "—" }));
        tr.appendChild(el("td", { text: w.AP || "—" }));
        tr.appendChild(el("td", { text: w.D || "—" }));
      }
      tbody.appendChild(tr);
    }
  }
  tbl.appendChild(tbody);
  return el("div", {}, [
    el("div", { class: "section-title" }, title),
    tbl,
  ]);
}

// ---------- Search ----------
function viewSearch(query) {
  setTitle(`Search: ${query}`);
  setBack("#/");
  const q = query.toLowerCase().trim();
  if (q.length < 2) {
    return render(el("div", { class: "empty" }, "Type at least 2 characters."));
  }

  const dsMatches = DB.Datasheets.filter(d => d.name.toLowerCase().includes(q)).slice(0, 40);
  const stratMatches = DB.Stratagems.filter(s => s.name.toLowerCase().includes(q)).slice(0, 20);
  const enhMatches = DB.Enhancements.filter(e => e.name.toLowerCase().includes(q)).slice(0, 20);
  const abilityMatches = DB.Abilities.filter(a => a.name.toLowerCase().includes(q)).slice(0, 20);

  const frag = document.createDocumentFragment();

  if (dsMatches.length) {
    const group = el("div", { class: "search-group" }, [el("h4", {}, `Datasheets (${dsMatches.length})`)]);
    const list = el("ul", { class: "list" }, dsMatches.map(d => {
      const f = idx.factionById.get(d.faction_id);
      return el("li", { class: "list-item", onclick: () => navigate(`#/datasheet/${d.id}`) }, [
        el("span", { class: "title", text: d.name }),
        el("span", { class: "meta", text: f?.name || "" }),
      ]);
    }));
    group.appendChild(list);
    frag.appendChild(group);
  }

  if (stratMatches.length) {
    const group = el("div", { class: "search-group" }, [el("h4", {}, `Stratagems (${stratMatches.length})`)]);
    for (const s of stratMatches) group.appendChild(renderStratagem(s));
    frag.appendChild(group);
  }

  if (enhMatches.length) {
    const group = el("div", { class: "search-group" }, [el("h4", {}, `Enhancements (${enhMatches.length})`)]);
    for (const e of enhMatches) {
      group.appendChild(el("div", { class: "card" }, [
        el("h3", {}, [e.name, " ", el("span", { class: "badge accent" }, `${e.cost} pts`)]),
        el("div", { class: "desc", html: e.description }),
      ]));
    }
    frag.appendChild(group);
  }

  if (abilityMatches.length) {
    const group = el("div", { class: "search-group" }, [el("h4", {}, `Abilities (${abilityMatches.length})`)]);
    for (const a of abilityMatches) {
      group.appendChild(el("div", { class: "card" }, [
        el("h3", {}, a.name),
        el("div", { class: "desc", html: a.description }),
      ]));
    }
    frag.appendChild(group);
  }

  if (!frag.children.length) frag.appendChild(el("div", { class: "empty" }, "No matches."));
  render(frag);
}

// ---------- Search bar wiring ----------
function setupSearch() {
  const btn = $("#search-btn");
  const bar = $("#search-bar");
  const input = $("#search-input");
  btn.addEventListener("click", () => {
    bar.hidden = !bar.hidden;
    if (!bar.hidden) setTimeout(() => input.focus(), 10);
  });
  let t;
  input.addEventListener("input", () => {
    clearTimeout(t);
    const v = input.value.trim();
    t = setTimeout(() => {
      if (v.length >= 2) navigate(`#/search/${encodeURIComponent(v)}`);
    }, 200);
  });
  input.addEventListener("keydown", (e) => {
    if (e.key === "Escape") { bar.hidden = true; input.value = ""; }
  });
}

// ---------- Init ----------
async function init() {
  setupSearch();
  window.addEventListener("hashchange", route);
  try {
    await loadAll();
    const lu = DB.Last_update[0];
    if (lu) $("#last-update").textContent = `Updated ${lu.last_update}`;
    route();
  } catch (e) {
    $("#app-main").innerHTML = `<div class="empty">Failed to load data: ${e.message}</div>`;
    console.error(e);
  }
  // Register SW (ignore on file://)
  if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
    navigator.serviceWorker.register("sw.js").catch(() => {});
  }
}

init();
