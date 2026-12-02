// Shift-Log add-on: day / month / year dropdowns instead of the phone's calendar dialog.
// Load AFTER tripsheet.js. To remove it, delete its one <script> line. Saved data is not touched.
(function () {
  const $ = (id) => document.getElementById(id);
  const two = (n) => String(n).padStart(2, "0");
  const SEL = "padding:12px 4px;font-size:18px;font-weight:bold;border-radius:6px;min-width:0;" +
    "background:var(--input-bg);color:var(--text-color);border:2px solid var(--input-border);";
  function dateSel(id) {
    const el = $(id);
    if (!el) return;
    const desc = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value");
    const MN = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const cy = new Date().getFullYear();
    const mk = (opts) => {
      const s = document.createElement("select");
      s.style.cssText = SEL;
      s.innerHTML = opts.map((o) => '<option value="' + o[0] + '">' + o[1] + "</option>").join("");
      return s;
    };
    const days = [], mons = [], yrs = [];
    for (let i = 1; i <= 31; i++) days.push([two(i), String(i)]);
    for (let i = 0; i < 12; i++) mons.push([two(i + 1), MN[i]]);
    for (let y = cy - 3; y <= cy + 1; y++) yrs.push([String(y), String(y)]);
    const sd = mk(days), sm = mk(mons), sy = mk(yrs);
    sd.style.flex = "1"; sm.style.flex = "1.3"; sy.style.flex = "1.4";
    const row = document.createElement("div");
    row.className = "toggle-row";
    row.appendChild(sd); row.appendChild(sm); row.appendChild(sy);
    el.style.display = "none";
    el.after(row);
    function show(v) {
      const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v || "");
      if (!m) return;
      if (!Array.prototype.some.call(sy.options, (o) => o.value === m[1])) {
        const o = document.createElement("option");
        o.value = o.textContent = m[1];
        sy.appendChild(o);
      }
      sy.value = m[1]; sm.value = m[2]; sd.value = m[3];
    }
    function push() {
      const last = new Date(+sy.value, +sm.value, 0).getDate();
      if (+sd.value > last) sd.value = two(last);
      desc.set.call(el, sy.value + "-" + sm.value + "-" + sd.value);
      el.dispatchEvent(new Event("input", { bubbles: true }));
    }
    [sd, sm, sy].forEach((s) => s.addEventListener("change", push));
    Object.defineProperty(el, "value", {
      configurable: true,
      get() { return desc.get.call(el); },
      set(v) { desc.set.call(el, v); show(v); },
    });
    show(desc.get.call(el));
  }
  dateSel("trDate");
  dateSel("entryDate");
})();
