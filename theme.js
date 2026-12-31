/* SHC Tools theme: dark-mode toggle, card icons, scroll reveal, counters.
   Decorative only — no calculator logic. */
(function () {
  "use strict";
  var root = document.documentElement;
  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ---- dark mode toggle (initial theme set by inline head script) ---- */
  var headerIn = document.querySelector(".header-in");
  if (headerIn) {
    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "theme-toggle";
    btn.setAttribute("aria-label", "Toggle dark mode");
    btn.setAttribute("aria-pressed", root.getAttribute("data-theme") === "dark" ? "true" : "false");
    btn.innerHTML =
      '<svg class="icon-moon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>' +
      '<svg class="icon-sun" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>';
    btn.addEventListener("click", function () {
      var next = root.getAttribute("data-theme") === "dark" ? "light" : "dark";
      root.setAttribute("data-theme", next);
      btn.setAttribute("aria-pressed", next === "dark" ? "true" : "false");
      try { localStorage.setItem("shc-theme", next); } catch (e) {}
    });
    headerIn.appendChild(btn);
  }

  /* ---- category icons on tool cards ---- */
  var P = {
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    money: '<rect x="2.5" y="6" width="19" height="12" rx="2"/><circle cx="12" cy="12" r="2.6"/><path d="M6 12h.01M18 12h.01"/>',
    percent: '<path d="M19 5L5 19"/><circle cx="7" cy="7" r="2.6"/><circle cx="17" cy="17" r="2.6"/>',
    calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
    scale: '<path d="M12 3v18M5 21h14M12 6l-5 0M12 6l5 0M7 6l-2.5 6a3.5 3.5 0 0 0 5 0L7 6zM17 6l-2.5 6a3.5 3.5 0 0 0 5 0L17 6z"/>',
    doc: '<path d="M6 2.5h8L19 7.5v14H6z"/><path d="M14 2.5v5h5M9 13h6M9 17h6"/>',
    chart: '<path d="M4 20V10M10 20V4M16 20v-8M21 20H3"/>',
    shield: '<path d="M12 3l7 3v6c0 4.4-3 7.4-7 9-4-1.6-7-4.6-7-9V6z"/><path d="M9 12l2 2 4-4"/>',
    globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.6 3.8 5.7 3.8 9S14.5 18.4 12 21c-2.5-2.6-3.8-5.7-3.8-9S9.5 5.6 12 3z"/>',
    spark: '<path d="M12 3l1.9 5.6L19.5 10l-5.6 1.9L12 17.5l-1.9-5.6L4.5 10l5.6-1.4z"/><path d="M19 16.5l.8 2.2 2.2.8-2.2.8L19 22.5l-.8-2.2-2.2-.8 2.2-.8z"/>',
    wallet: '<path d="M3 7a2 2 0 0 1 2-2h13a1 1 0 0 1 1 1v2"/><path d="M3 7v10a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1H5a2 2 0 0 1-2-2z"/><path d="M16.5 14h.01"/>',
    briefcase: '<rect x="3" y="7.5" width="18" height="12.5" rx="2"/><path d="M9 7.5V6a3 3 0 0 1 3-3v0a3 3 0 0 1 3 3v1.5M3 13h18"/>',
    receipt: '<path d="M6 2.5h12v19l-2-1.4-2 1.4-2-1.4-2 1.4-2-1.4-2 1.4z"/><path d="M9 7.5h6M9 11.5h6M9 15.5h4"/>',
    gift: '<rect x="3.5" y="8" width="17" height="4"/><path d="M5.5 12v9h13v-9M12 8v13M12 8s-4.5.2-4.5-2.3C7.5 3.2 12 3.6 12 8zM12 8s4.5.2 4.5-2.3C16.5 3.2 12 3.6 12 8z"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2.5 12h2M19.5 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    key: '<circle cx="8" cy="15.5" r="4.5"/><path d="M11.3 12.2L20 3.5M16.5 7l3 3M13.8 9.7l2.2 2.2"/>',
    qr: '<rect x="3.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.5"/><path d="M13.5 13.5h3v3h-3zM20.5 16.5v4h-4"/>',
    calc: '<rect x="5" y="2.5" width="14" height="19" rx="2"/><path d="M8.5 6.5h7M8.5 11h.01M12 11h.01M15.5 11h.01M8.5 14.5h.01M12 14.5h.01M15.5 14.5h.01M8.5 18h.01M12 18h.01M15.5 18h.01"/>'
  };
  var CHIP_COLORS = ["", "amber", "teal", "violet", "blue", "rose"];
  function chipColor(href) {
    var h = 0;
    for (var i = 0; i < href.length; i++) h = (h * 31 + href.charCodeAt(i)) >>> 0;
    return CHIP_COLORS[h % CHIP_COLORS.length];
  }
  function iconFor(href) {
    var c = chipColor(href);
    if (/qr-code/.test(href)) return ["qr", c];
    if (/password/.test(href)) return ["key", c];
    if (/bonus/.test(href)) return ["gift", c];
    if (/two-jobs|availability|resignation/.test(href)) return ["briefcase", c];
    if (/gst|hst|discount|emi|loan/.test(href)) return ["receipt", c];
    if (/percent|raise|differential/.test(href)) return ["percent", c];
    if (/take-home|ei-calculator|stat-holiday/.test(href)) return ["wallet", c];
    if (/calendar|deadlines|pto|date|\/age-/.test(href)) return ["calendar", c];
    if (/laws|claim|minimum|sick/.test(href)) return ["scale", c];
    if (/paycheck|salary|wage|tips|tip-|interest/.test(href)) return ["money", c];
    if (/shift-schedule|shift-swap/.test(href)) return ["sun", c];
    if (/time|hours|shift|schedule|timesheet|overtime|zone/.test(href)) return ["clock", c];
    if (/generator|letter|form|email|request|word/.test(href)) return ["doc", c];
    if (/blog|guide|how-/.test(href)) return ["chart", c];
    if (/everyday|unit|converter/.test(href)) return ["globe", c];
    return ["calc", c];
  }
  document.querySelectorAll(".tool-card").forEach(function (card) {
    if (card.querySelector(".card-icon")) return;
    var pair = iconFor(card.getAttribute("href") || "");
    var chip = document.createElement("span");
    chip.className = "card-icon" + (pair[1] ? " " + pair[1] : "");
    chip.setAttribute("aria-hidden", "true");
    chip.innerHTML = '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">' + P[pair[0]] + "</svg>";
    card.insertBefore(chip, card.firstChild);
  });

  /* ---- animated counters (homepage stats) ---- */
  document.querySelectorAll("[data-count]").forEach(function (el) {
    var target = parseInt(el.getAttribute("data-count"), 10) || 0;
    if (reduceMotion || !("IntersectionObserver" in window)) { el.textContent = target; return; }
    var io = new IntersectionObserver(function (entries) {
      if (!entries[0].isIntersecting) return;
      io.disconnect();
      var start = null;
      function step(ts) {
        if (!start) start = ts;
        var p = Math.min((ts - start) / 1700, 1);
        el.textContent = Math.round(target * (1 - Math.pow(1 - p, 3)));
        if (p < 1) requestAnimationFrame(step);
      }
      requestAnimationFrame(step);
    }, { threshold: 0.2 });
    io.observe(el);
  });

  /* ---- scroll reveal ---- */
  if (reduceMotion || !("IntersectionObserver" in window)) return;
  var targets = document.querySelectorAll(
    ".tool-card, .mini-card, details, .answer-box, .calculator, .stats-strip .stat-tile"
  );
  var io2 = new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) {
      if (entry.isIntersecting) {
        entry.target.classList.add("in");
        io2.unobserve(entry.target);
      }
    });
  }, { threshold: 0.05, rootMargin: "0px 0px -24px 0px" });
  targets.forEach(function (el) {
    var rect = el.getBoundingClientRect();
    /* already visible (or scrolled past via anchor): show at once, never hide */
    if (rect.top < window.innerHeight * 0.92) return;
    el.classList.add("reveal");
    var sibs = el.parentElement ? el.parentElement.children : [];
    var idx = Array.prototype.indexOf.call(sibs, el);
    el.style.transitionDelay = (Math.max(idx, 0) % 4) * 90 + "ms";
    io2.observe(el);
  });
  /* safety net: anything in view after 3s becomes visible even if IO missed it */
  setTimeout(function () {
    document.querySelectorAll(".reveal:not(.in)").forEach(function (el) {
      if (el.getBoundingClientRect().top < window.innerHeight) el.classList.add("in");
    });
  }, 3000);
})();
