// Shift-Log add-on (v2): address box, time stamp, N.T. (no transport charged), Trip sheet view + search.
// v2 changes: time uses two dropdowns (no Chrome clock dialog); "Truck was empty" fixes for a stale load.
// Load AFTER all other scripts: <script src="tripsheet.js"></script> as the last script line before </body>.
// To remove it, delete that one line. Your saved data is not touched.
(function () {
  const $ = (id) => document.getElementById(id);
  let mode = "home", nt = false, touched = false;
  const nowHM = () => new Date().toTimeString().slice(0, 5);
  const two = (n) => String(n).padStart(2, "0");

  const hist = $("historyList").closest(".card");

  // ---- fields on the Loading / Offloading screens (under Invoice number) ----
  const box = document.createElement("div");
  box.style.display = "none";
  box.innerHTML =
    '<label>Address (optional)</label>' +
    '<input type="text" id="evAddr" list="addrList" placeholder="e.g. 5 Conja Close, Franskraal" autocomplete="off">' +
    '<datalist id="addrList"></datalist>' +
    '<label>Time leaving</label><input type="time" id="evTime">' +
    '<div id="ntWrap"><label>Transport</label><div class="toggle-row">' +
    '<button class="tog on" id="ntYes" onclick="trNtSet(false)">Charged</button>' +
    '<button class="tog" id="ntNo" onclick="trNtSet(true)">No transport (N.T.)</button></div></div>' +
    '<button class="small-btn" style="margin-top:14px" onclick="trEmptyNow()">Truck is actually empty (clear old load)</button>';
  $("evInv").after(box);

  // ---- time: two dropdowns instead of the Chrome clock dialog (the dialog was cut off on this phone) ----
  const SEL = "flex:1;padding:12px;font-size:18px;font-weight:bold;border-radius:6px;" +
    "background:var(--input-bg);color:var(--text-color);border:2px solid var(--input-border);";
  let ho = "", mo = "";
  for (let i = 0; i < 24; i++) ho += '<option value="' + two(i) + '">' + two(i) + "</option>";
  for (let i = 0; i < 60; i++) mo += '<option value="' + two(i) + '">' + two(i) + "</option>";
  const tw = document.createElement("div");
  tw.className = "toggle-row";
  tw.innerHTML = '<select id="evHH" style="' + SEL + '">' + ho + '</select><select id="evMM" style="' + SEL + '">' + mo + "</select>";
  $("evTime").style.display = "none";
  $("evTime").after(tw);
  function syncSel() {
    const p = ($("evTime").value || nowHM()).split(":");
    $("evHH").value = p[0];
    $("evMM").value = p[1];
  }
  function selChange() {
    $("evTime").value = $("evHH").value + ":" + $("evMM").value;
    touched = true;
  }
  $("evHH").addEventListener("change", selChange);
  $("evMM").addEventListener("change", selChange);
  $("evTime").addEventListener("input", () => (touched = true));
  syncSel();

  window.trNtSet = function (v) {
    nt = v;
    $("ntYes").classList.toggle("on", !v);
    $("ntNo").classList.toggle("on", v);
  };

  function fillAddr() {
    const seen = {};
    events.forEach((e) => { if (e.addr) seen[e.addr] = 1; });
    $("addrList").innerHTML = Object.keys(seen).map((a) => '<option value="' + esc(a) + '">').join("");
  }

  // ---- Trip sheet card ----
  const card = document.createElement("div");
  card.className = "card";
  card.style.display = "none";
  card.innerHTML =
    '<h3>Trip sheet</h3><label>Date</label><input type="date" id="trDate">' +
    '<label>Search all dates: address, invoice or product</label>' +
    '<input type="text" id="trQ" placeholder="e.g. Franskraal or 2329474">' +
    '<div id="trList"></div><div class="note" id="trSum"></div>' +
    '<button class="small-btn" style="margin-top:12px" onclick="trCopy()">Copy as text</button>' +
    '<div class="info-msg" id="trInfo"></div>';
  hist.after(card);
  $("trDate").addEventListener("input", trRender);
  $("trQ").addEventListener("input", trRender);

  const pal = (e) => (e ? e.truckP + (e.trailer ? e.trailerP : 0) : 0);
  function pcs(e) {
    const m = {};
    (e && Array.isArray(e.cargo) ? e.cargo : []).forEach((l) => {
      m[l.n] = (m[l.n] || 0) + (l.u ? l.q : l.p * l.pp);
    });
    return m;
  }
  function held(e) {
    const m = pcs(e);
    const t = Object.keys(m).filter((n) => m[n] > 0).map((n) => m[n] + " × " + n).join(", ");
    return t || pal(e) + " pallets";
  }
  function what(i) {
    const prev = events[i - 1], cur = events[i];
    const a = pcs(prev), b = pcs(cur), off = [], on = [];
    Object.keys(Object.assign({}, a, b)).forEach((n) => {
      const x = (a[n] || 0) - (b[n] || 0);
      if (x > 0) off.push(x + " × " + n);
      else if (x < 0) on.push(-x + " × " + n);
    });
    const dp = pal(prev) - pal(cur);
    let t = "";
    if (off.length) t += "Off: " + off.join(", ");
    if (on.length) t += (t ? " · " : "") + "Loaded: " + on.join(", ");
    if (!t && dp > 0) t = "Off: " + dp + " pallet" + (dp > 1 ? "s" : "");
    if (!t && dp < 0) t = "Loaded: " + -dp + " pallet" + (dp < -1 ? "s" : "");
    return t;
  }
  function clearLoad(k) {
    const e = events[k];
    e.truckP = 0;
    e.trailerP = 0;
    e.cargo = [];
  }
  function refresh() {
    persistEvents();
    if (typeof renderStatus === "function") renderStatus();
    if (typeof renderHistory === "function") renderHistory();
  }

  let shown = [];
  function trRender() {
    const q = $("trQ").value.trim().toLowerCase(), d = $("trDate").value;
    shown = [];
    events.forEach((e, i) => {
      if (!(e.inv || e.addr)) return;
      const hay = ((e.addr || "") + " " + (e.inv || "") + " " +
        (Array.isArray(e.cargo) ? e.cargo.map((l) => l.n).join(" ") : "")).toLowerCase();
      if (q ? hay.indexOf(q) < 0 : e.date !== d) return;
      shown.push(i);
    });
    if (q) shown.reverse();
    let h = "", nts = 0;
    shown.forEach((i) => {
      const e = events[i], w = what(i);
      if (e.nt) nts++;
      h += '<div class="est-row"><span><b>' + esc(e.time || "--:--") + "</b>" + (q ? " · " + esc(e.date || "") : "") +
        (e.inv ? " · Inv " + esc(e.inv) : "") + (e.nt ? " · <b>N.T.</b>" : "") +
        '<span class="mix">' + esc(e.addr || "(no address)") + "</span>" +
        '<span class="mix">' + esc(w) + "</span>" +
        (i > 0 && w.indexOf("Off:") === 0
          ? '<button class="small-btn" style="margin:8px 0 0 0" onclick="trEmpty(' + i + ')">Truck was empty</button>'
          : "") +
        "</span><span>" +
        '<button class="small-btn" style="margin:0 6px 6px 0" onclick="trEdit(' + i + ')">Edit</button>' +
        '<button class="small-btn" style="margin:0" onclick="trNT(' + i + ')">N.T.</button></span></div>';
    });
    $("trList").innerHTML = h || '<div class="note">' + (q ? "Nothing found." : "No stops logged on this date.") + "</div>";
    $("trSum").innerText = shown.length ? shown.length + " stop" + (shown.length > 1 ? "s" : "") + ", " + nts + " with no transport charged (N.T.)" : "";
    $("trInfo").innerText = "";
  }
  window.trEdit = function (i) {
    const e = events[i];
    const a = prompt("Address?", e.addr || "");
    if (a === null) return;
    const t = prompt("Time leaving (HH:MM)?", e.time || "");
    if (t === null) return;
    e.addr = a.trim();
    if (/^\d{1,2}[:.]\d{2}$/.test(t.trim())) e.time = t.trim().replace(".", ":").padStart(5, "0");
    persistEvents(); fillAddr(); trRender();
  };
  window.trNT = function (i) { events[i].nt = !events[i].nt; persistEvents(); trRender(); };

  // Fix an old stop: the truck was really empty before this one, so clear the earlier (stale) load
  window.trEmpty = function (i) {
    const p = events[i - 1];
    if (!p) return;
    if (!confirm("Was the truck empty before this stop?\n\nThis clears the earlier load (" + held(p) +
      "), so it no longer shows as Off here and the km up to this stop count as empty.")) return;
    clearLoad(i - 1);
    refresh();
    trRender();
  };
  // Before loading: the app thinks something is still on the truck, but it is empty
  window.trEmptyNow = function () {
    const l = events[events.length - 1];
    if (!l || (pal(l) === 0 && !Object.keys(pcs(l)).length)) {
      alert("The app already shows the truck as empty.");
      return;
    }
    if (!confirm("The app thinks the truck still carries: " + held(l) + ".\n\nClear it and mark the truck empty?")) return;
    clearLoad(events.length - 1);
    persistEvents();
    location.reload();
  };

  window.trCopy = function () {
    const txt = shown.map((i) => {
      const e = events[i];
      return [e.date, e.time || "", e.inv || "", e.addr || "", e.nt ? "N.T." : "", what(i)].join("\t");
    }).join("\n");
    try {
      navigator.clipboard.writeText(txt).then(
        () => ($("trInfo").innerText = "Copied. Paste into Notes or a message."),
        () => ($("trInfo").innerText = txt));
    } catch (x) { $("trInfo").innerText = txt; }
  };

  // ---- home button ----
  const hb = document.createElement("button");
  hb.className = "hbtn alt";
  hb.textContent = "📋 Trip sheet";
  hb.setAttribute("onclick", "shiftGo('trip')");
  const hr = document.querySelector(".hrow");
  hr.parentNode.insertBefore(hb, hr);

  // ---- screen switching ----
  const oGo = window.shiftGo;
  window.shiftGo = function (m, msg) {
    if (m === "trip") {
      oGo("hist");
      hist.style.display = "none";
      card.style.display = "block";
      mode = "trip";
      $("trDate").value = todayISO();
      $("trQ").value = "";
      trRender();
      return;
    }
    oGo(m, msg);
    card.style.display = "none";
    mode = m;
    const stop = m === "load" || m === "off";
    box.style.display = stop ? "block" : "none";
    $("ntWrap").style.display = m === "off" ? "block" : "none";
    if (stop) {
      $("evAddr").value = "";
      $("evTime").value = nowHM();
      syncSel();
      touched = false;
      trNtSet(false);
    }
  };

  // ---- stamp address / time / N.T. onto the status change when it is logged ----
  const oLog = window.logStatus;
  window.logStatus = function () {
    const stop = mode === "load" || mode === "off";
    const a = stop ? $("evAddr").value.trim() : "";
    const t = stop ? (touched && $("evTime").value ? $("evTime").value : nowHM()) : "";
    const n = mode === "off" && nt;
    const before = events.length;
    oLog();
    if (events.length > before) {
      const e = events[events.length - 1];
      if (a) e.addr = a;
      if (t) e.time = t;
      if (n) e.nt = true;
      persistEvents();
      fillAddr();
    }
  };

  fillAddr();
})();
