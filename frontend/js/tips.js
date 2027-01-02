/* Share buttons of the "Real Life Hacks" pages (classic script). On a phone the normal share window opens (WhatsApp and so on), otherwise the text is copied.
   The children's app has no way out to other apps, so the buttons stay hidden there. */
(function () {
  "use strict";
  if (window.LQ_PLATFORM && window.LQ_PLATFORM.kind === "capacitor") return;
  var canonical = document.querySelector('link[rel="canonical"]'), url = canonical ? canonical.href : location.href;
  Array.prototype.forEach.call(document.querySelectorAll("button.share"), function (b) {
    var label = b.textContent; b.hidden = false;
    b.addEventListener("click", function () {
      var a = b.closest("article"), text = a ? Array.prototype.map.call(a.querySelectorAll("h2, p"), function (e) { return e.textContent.trim(); }).join("\n") : document.querySelector("h1").textContent.trim();
      var copy = function () { return navigator.clipboard.writeText(text + "\n\nGyanRun: " + url).then(function () { b.textContent = "\u2705 " + document.body.dataset.copied; setTimeout(function () { b.textContent = label; }, 2500); }).catch(function () { window.prompt(label, text + "\n" + url); }); };
      if (!navigator.share) { copy(); return; }
      navigator.share({ title: "GyanRun", text: text, url: url }).catch(function (e) { if (e && e.name !== "AbortError") copy(); });
    });
  });
})();
