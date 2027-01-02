/* SHC Tools — cookie consent banner + Google Consent Mode v2 + Google tag.
   Lightweight banner, self-hosted.
   Choice is stored in localStorage ("shc-cookie-consent"); the banner does
   not reappear after a choice. Reopen it any time via the footer's
   "Cookie settings" link or window.shcConsent.open().

   GOOGLE TAG: container GTM-MWXHNDRZ loads on every public page AFTER
   Consent Mode v2 defaults (all denied) are queued, so no analytics or
   advertising cookies are set until the visitor accepts. Accept grants
   analytics_storage only; ad_storage / ad_user_data / ad_personalization
   stay denied (no ads yet). Reject keeps everything denied. */
(function () {
  "use strict";
  var SHC_GTM_ID = "GTM-MWXHNDRZ";
  var KEY = "shc-cookie-consent";
  var VERSION = 1;

  /* ---- Google Consent Mode v2: default DENIED before anything loads ---- */
  window.dataLayer = window.dataLayer || [];
  function gtag() { window.dataLayer.push(arguments); }
  window.gtag = window.gtag || gtag;
  gtag("consent", "default", {
    ad_storage: "denied",
    ad_user_data: "denied",
    ad_personalization: "denied",
    analytics_storage: "denied",
    functionality_storage: "granted",
    security_storage: "granted",
    wait_for_update: 500
  });
  gtag("set", "ads_data_redaction", true);
  gtag("set", "url_passthrough", true);

  function readChoice() {
    try {
      var raw = localStorage.getItem(KEY);
      if (!raw) return null;
      var parsed = JSON.parse(raw);
      if (parsed && (parsed.choice === "accepted" || parsed.choice === "rejected")) return parsed;
    } catch (e) {}
    return null;
  }

  var tagLoaded = false;
  function loadGoogleTag() {
    if (tagLoaded) return;
    tagLoaded = true;
    var s = document.createElement("script");
    s.async = true;
    s.src = "https://www.googletagmanager.com/gtm.js?id=" + encodeURIComponent(SHC_GTM_ID);
    document.head.appendChild(s);
    gtag("js", new Date());
  }

  function applyConsent(choice) {
    var granted = choice === "accepted";
    gtag("consent", "update", {
      ad_storage: "denied",
      ad_user_data: "denied",
      ad_personalization: "denied",
      analytics_storage: granted ? "granted" : "denied"
    });
    window.dataLayer.push({ event: "cookie_consent_update", cookie_consent: choice });
  }

  function saveChoice(choice) {
    try {
      localStorage.setItem(KEY, JSON.stringify({
        choice: choice, version: VERSION, ts: new Date().toISOString()
      }));
    } catch (e) {}
    applyConsent(choice);
  }

  /* Returning visitor: apply stored choice immediately, no banner. */
  var stored = readChoice();
  if (stored) applyConsent(stored.choice);
  /* Load the Google tag with the consent state above already queued:
     denied by default, analytics granted only for a stored Accept. */
  loadGoogleTag();

  /* ---- banner UI ---- */
  var CSS =
    ".shc-consent{position:fixed;left:12px;right:12px;bottom:12px;z-index:60;max-width:680px;margin:0 auto;" +
    "background:var(--card,#fff);color:var(--ink,#10222f);border:1px solid var(--border,#d3e0ea);" +
    "border-radius:16px;box-shadow:var(--shadow-lg,0 20px 44px rgba(0,0,0,.25));padding:16px 18px;" +
    "display:flex;flex-wrap:wrap;gap:12px 18px;align-items:center}" +
    ".shc-consent p{margin:0;flex:1 1 300px;font-size:.94rem;line-height:1.5}" +
    ".shc-consent .shc-consent-btns{display:flex;gap:10px;flex-wrap:wrap}" +
    ".shc-consent button{font:inherit;font-weight:700;cursor:pointer;border-radius:999px;" +
    "padding:10px 22px;border:2px solid var(--brand2,#0e7490);min-height:44px}" +
    ".shc-consent .shc-accept{background:var(--grad,linear-gradient(120deg,#0a3556,#0d9488));color:#fff;border-color:transparent}" +
    ".shc-consent .shc-reject{background:transparent;color:var(--ink,#10222f)}" +
    ".shc-consent button:hover{filter:brightness(1.08)}" +
    "@media (max-width:560px){.shc-consent{left:8px;right:8px;bottom:8px;padding:14px}" +
    ".shc-consent .shc-consent-btns{width:100%}.shc-consent button{flex:1}}";

  var banner = null;
  function closeBanner() {
    if (banner && banner.parentNode) banner.parentNode.removeChild(banner);
    banner = null;
  }
  function openBanner() {
    if (banner) { banner.querySelector(".shc-accept").focus(); return; }
    if (!document.getElementById("shc-consent-css")) {
      var style = document.createElement("style");
      style.id = "shc-consent-css";
      style.textContent = CSS;
      document.head.appendChild(style);
    }
    banner = document.createElement("div");
    banner.className = "shc-consent";
    banner.setAttribute("role", "region");
    banner.setAttribute("aria-label", "Cookie consent");
    banner.innerHTML =
      "<p><strong>We value your privacy.</strong> We use essential storage to remember " +
      "your theme and this choice. Analytics and advertising cookies are used " +
      "<strong>only if you accept</strong>. See our " +
      '<a href="/privacy-policy#cookies">Privacy Policy</a>.</p>' +
      '<div class="shc-consent-btns">' +
      '<button type="button" class="shc-reject">Reject</button>' +
      '<button type="button" class="shc-accept">Accept</button></div>';
    banner.querySelector(".shc-accept").addEventListener("click", function () {
      saveChoice("accepted"); closeBanner();
    });
    banner.querySelector(".shc-reject").addEventListener("click", function () {
      saveChoice("rejected"); closeBanner();
    });
    document.body.appendChild(banner);
  }

  /* Footer "Cookie settings" link reopens the banner to change the choice. */
  document.addEventListener("click", function (e) {
    var link = e.target.closest ? e.target.closest("[data-cookie-settings]") : null;
    if (link) { e.preventDefault(); openBanner(); }
  });

  window.shcConsent = {
    get: function () { var c = readChoice(); return c ? c.choice : null; },
    open: openBanner,
    set: function (choice) {
      if (choice === "accepted" || choice === "rejected") { saveChoice(choice); closeBanner(); }
    }
  };

  if (!stored) {
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", openBanner);
    } else {
      openBanner();
    }
  }
})();
