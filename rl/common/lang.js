// Two languages on one page. Order: ?lang=en in the address, the last choice, the browser's language, English.
// Fixed text: <p data-en="English">中文</p> (data-en-label for aria-label). Changing text: Lang.put(el, zh, en).
// Text drawn on a canvas: Lang.tr(zh, en), and Lang.on(redraw). Switching never touches the training.
const Lang = (() => {
  const all = new Map(), again = [], code = v => /^zh/i.test(v || "") ? "zh" : /^en/i.test(v || "") ? "en" : null;
  const keep = v => { try { localStorage.setItem("rl-lang", v); } catch {} };
  let kept = null; try { kept = localStorage.getItem("rl-lang"); } catch {}
  const asked = code(new URLSearchParams(location.search).get("lang")); if (asked) keep(asked);
  let now = asked || code(kept) || code(navigator.language) || "en";
  const tr = (zh, en) => now === "zh" ? zh : en;
  const write = (el, key, [zh, en, html]) => { const v = tr(zh, en); if (key !== "body") el.setAttribute(key, v); else if (html) el.innerHTML = v; else el.textContent = v; };
  function put(el, zh, en, key = "body", html = false) { if (!all.has(el)) all.set(el, {}); write(el, key, all.get(el)[key] = [zh, en, html]); }
  function set(v) {
    now = v; keep(v); document.documentElement.lang = tr("zh-Hant", "en");
    try { const u = new URL(location.href); u.searchParams.set("lang", v); history.replaceState(null, "", u); } catch {}
    for (const [el, m] of all) if (el.isConnected) for (const k in m) write(el, k, m[k]); else all.delete(el);
    again.forEach(f => f());
  }
  function button(nav) {                                // shows the other language's own name
    const b = document.createElement("button"); b.id = "lang"; b.style.cssText = "float:right;padding:3px 14px;font-size:15px"; nav.style.display = "flow-root";
    const name = () => { b.textContent = tr("English", "中文"); b.lang = tr("en", "zh-Hant"); }; b.onclick = () => { set(tr("en", "zh")); name(); }; name(); nav.prepend(b);
  }
  document.documentElement.lang = tr("zh-Hant", "en");
  document.querySelectorAll("[data-en]").forEach(e => put(e, e.innerHTML, e.dataset.en, "body", true));
  document.querySelectorAll("[data-en-label]").forEach(e => put(e, e.getAttribute("aria-label"), e.dataset.enLabel, "aria-label"));
  document.querySelectorAll("nav").forEach(button);
  return { tr, put, button, on: f => again.push(f), some: (n, w) => `${n.toLocaleString()} ${w}${n === 1 ? "" : "s"}` };
})();
