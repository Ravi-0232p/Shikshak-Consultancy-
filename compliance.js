(function () {
  "use strict";
  const KEY = "shikshak_cookie_choice_v1";

  function addMobileNavigation() {
    const header = document.querySelector("header");
    const nav = header && header.querySelector("nav");
    if (!header || !nav || header.querySelector(".mobile-menu-toggle")) return;

    const button = document.createElement("button");
    button.type = "button";
    button.className = "mobile-menu-toggle";
    button.setAttribute("aria-expanded", "false");
    button.setAttribute("aria-controls", "site-navigation");
    button.innerHTML = '<span class="menu-icon" aria-hidden="true"><i></i><i></i><i></i></span><span>Menu</span>';
    nav.id = nav.id || "site-navigation";
    header.insertBefore(button, nav);

    function closeMenu() {
      nav.classList.remove("is-open");
      button.setAttribute("aria-expanded", "false");
      button.querySelector("span:last-child").textContent = "Menu";
    }
    button.addEventListener("click", function () {
      const open = button.getAttribute("aria-expanded") !== "true";
      nav.classList.toggle("is-open", open);
      button.setAttribute("aria-expanded", String(open));
      button.querySelector("span:last-child").textContent = open ? "Close" : "Menu";
    });
    nav.querySelectorAll("a").forEach(function (link) {
      link.addEventListener("click", closeMenu);
    });
    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape") closeMenu();
    });
    document.addEventListener("click", function (event) {
      if (!header.contains(event.target)) closeMenu();
    });
    window.addEventListener("resize", function () {
      if (window.innerWidth > 760) closeMenu();
    });
  }

  function addConsent() {
    document.querySelectorAll("form").forEach(function(form) {
      if (form.querySelector("[data-privacy-consent]")) return;
      const box = document.createElement("fieldset");
      box.className = "consent-fields";
      box.innerHTML =
        '<legend>Privacy &amp; communication choices</legend>' +
        '<label class="consent-option"><input type="checkbox" name="privacyConsent" value="yes" required data-privacy-consent><span class="consent-copy">I confirm I am the parent/guardian or an authorised adult submitting this enquiry, and agree that SHIKSHAK CONSULTANCY may use the details I provide to respond and coordinate the requested service. Read our <a href="privacy-policy.html" target="_blank" rel="noopener">Privacy Policy</a>.</span></label>' +
        '<label class="consent-option"><input type="checkbox" name="marketingConsent" value="yes"><span class="consent-copy">I would also like to receive optional updates and offers. <strong>(Optional)</strong></span></label>';
      const submit = form.querySelector('button[type="submit"],input[type="submit"]');
      if (submit) form.insertBefore(box, submit); else form.appendChild(box);
    });
  }

  function save(value) {
    try { localStorage.setItem(KEY, JSON.stringify({choice:value,savedAt:new Date().toISOString(),policyVersion:"2026-12-02"})); } catch(e) {}
    const banner=document.getElementById("cookie-consent-banner"); if(banner) banner.remove();
  }
  function show(force) {
    let saved=null; try { saved=localStorage.getItem(KEY); } catch(e) {}
    if(saved && !force) return;
    const old=document.getElementById("cookie-consent-banner"); if(old) old.remove();
    const banner=document.createElement("section");
    banner.id="cookie-consent-banner"; banner.className="cookie-banner";
    banner.setAttribute("role","dialog"); banner.setAttribute("aria-label","Cookie preferences");
    banner.innerHTML='<div class="cookie-banner-inner"><div><strong>Cookie choices</strong><p>We use essential browser storage to remember your choice. Optional analytics or advertising cookies are not enabled by this banner.</p><a href="cookies.html">Cookie Policy</a> · <a href="privacy-policy.html">Privacy Policy</a></div><div class="cookie-actions"><button type="button" data-cookie-choice="essential">Reject optional</button><button type="button" data-cookie-choice="all" class="primary">Accept</button></div></div>';
    document.body.appendChild(banner);
    banner.querySelectorAll("[data-cookie-choice]").forEach(function(b){b.addEventListener("click",function(){save(b.dataset.cookieChoice);});});
  }
  document.addEventListener("DOMContentLoaded",function(){
    addMobileNavigation();
    addConsent();
    show(false);
    const open=document.getElementById("open-cookie-settings");
    if(open) open.addEventListener("click",function(){show(true);});
    const button=document.createElement("button");
    button.type="button"; button.className="cookie-settings-link"; button.textContent="Cookie settings";
    button.addEventListener("click",function(){show(true);});
    document.body.appendChild(button);
  });
})();