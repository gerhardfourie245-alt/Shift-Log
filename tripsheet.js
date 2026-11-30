// Shift-Log add-on: address box, time stamp, N.T. (no transport charged), Trip sheet view + search.
// Load AFTER all other scripts: <script src="tripsheet.js"></script> as the last script line before </body>.
// To remove it, delete that one line. Your saved data is not touched.
(function () {
  const $ = (id) => document.getElementById(id);
  let mode = "home", nt = false, touched = false;
  const nowHM = () => new Date().toTimeString().slice(0, 5);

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
    '<button class="tog" id="ntNo" onclick="trNtSet(true)">No transport (N.T.)</button></div></div>';
  $("evInv").after(box);
  $("evTime").addEventListener("input", () => (touched = true));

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
      const e = events[i];
      if (e.nt) nts++;
      h += '<div class="est-row"><span><b>' + esc(e.time || "--:--") + "</b>" + (q ? " · " + esc(e.date || "") : "") +
        (e.inv ? " · Inv " + esc(e.inv) : "") + (e.nt ? " · <b>N.T.</b>" : "") +
        '<span class="mix">' + esc(e.addr || "(no address)") + "</span>" +
        '<span class="mix">' + esc(what(i)) + "</span></span><span>" +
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
