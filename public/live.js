// Keeps the page current through one Server-Sent Events connection to
// /events (src/live.ts): reloads when the server's version differs from the
// one this page was rendered with. Widgets listen with
//   live.on("name", function (data) { … })
(function () {
  var rendered = document.documentElement.getAttribute("data-version");
  var handlers = {};
  var source;

  window.live = {
    on: function (event, fn) {
      (handlers[event] = handlers[event] || []).push(fn);
      if (source) source.addEventListener(event, dispatch);
    },
  };

  function dispatch(e) {
    var data = e.data;
    try { data = JSON.parse(data); } catch (_) {}
    (handlers[e.type] || []).forEach(function (fn) { fn(data); });
  }

  function connect() {
    source = new EventSource("/events");
    source.addEventListener("version", function (e) {
      if (e.data && e.data !== rendered) location.reload();
    });
    // New text for a widget: { target, parts: { name: text } } fills its
    // [data-part] elements in place.
    source.addEventListener("parts", function (e) {
      var msg = JSON.parse(e.data);
      var root = document.querySelector('[data-widget="' + msg.target + '"]');
      if (!root) return;
      Object.keys(msg.parts).forEach(function (name) {
        // "@x" sets data-x on the widget itself (e.g. which icon to show).
        if (name.charAt(0) === "@") return root.setAttribute("data-" + name.slice(1), msg.parts[name]);
        var el = root.querySelector('[data-part="' + name + '"]');
        if (el) el.textContent = msg.parts[name];
      });
    });
    // A widget re-rendered on the server: { target, html } replaces its contents.
    source.addEventListener("html", function (e) {
      var msg = JSON.parse(e.data);
      var root = document.querySelector('[data-widget="' + msg.target + '"]');
      if (root) root.innerHTML = msg.html;
      fit();
    });
    Object.keys(handlers).forEach(function (event) { source.addEventListener(event, dispatch); });
    // The browser retries on its own after a dropped connection; this covers
    // the case where it gives up (an error response instead of a refusal).
    source.onerror = function () {
      if (source.readyState === EventSource.CLOSED) setTimeout(connect, 5000);
    };
  }

  // A list marked data-fit shows only the items that fit inside its panel,
  // so long lists fill the space without a half-cut row at the bottom.
  function fit() {
    document.querySelectorAll("[data-fit]").forEach(function (list) {
      var panel = list.closest(".panel");
      if (!panel) return;
      var limit = panel.getBoundingClientRect().bottom - parseFloat(getComputedStyle(panel).paddingBottom) * scale();
      var full = false;
      Array.prototype.forEach.call(list.children, function (item) {
        item.style.display = "";
        if (full || item.getBoundingClientRect().bottom > limit) {
          item.style.display = "none";
          full = true;
        }
      });
    });
  }
  function scale() {
    return parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--scale")) || 1;
  }
  window.addEventListener("resize", function () { setTimeout(fit, 0); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(fit);
  fit();

  connect();
})();
