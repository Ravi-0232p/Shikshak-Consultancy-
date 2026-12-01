(function () {
  "use strict";
  const KEY = "shikshak_cookie_choice_v1";
  function addConsent() {
    document.querySelectorAll("form").forEach(function(form) {
      if (form.querySelector("[data-privacy-consent]")) return;
      const box = document.createElement("fieldset");
      box.className = "consent-fields";
      box.innerHTML = '<legend>Privacy & communication choices</legend>' +
        '<label class="consent-option"><input type="checkbox" name="privacyConsent" value="yes" required data-privacy-consent> I confirm I am the parent/guardian or an authorised adult submitting this enquiry, and agree that SHIKSHAK CONSULTANCY may use the details I provide to respond and coordinate the requested service. <a href="privacy-policy.html" target="_blank" rel="noopener">Privacy Policy</a>.</label>' +
        '<label class="consent-option"><input type="checkbox" name="marketingConsent" value="yes"> I would also like to receive optional updates and offers. (Optional)</label>';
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
    addConsent(); show(false);
    const open=document.getElementById("open-cookie-settings");
    if(open) open.addEventListener("click",function(){show(true);});
    const button=document.createElement("button"); button.type="button"; button.className="cookie-settings-link"; button.textContent="Cookie settings";
    button.addEventListener("click",function(){show(true);}); document.body.appendChild(button);
  });
})();