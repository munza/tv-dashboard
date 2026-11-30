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
        var el = root.querySelector('[data-part="' + name + '"]');
        if (el) el.textContent = msg.parts[name];
      });
    });
    Object.keys(handlers).forEach(function (event) { source.addEventListener(event, dispatch); });
    // The browser retries on its own after a dropped connection; this covers
    // the case where it gives up (an error response instead of a refusal).
    source.onerror = function () {
      if (source.readyState === EventSource.CLOSED) setTimeout(connect, 5000);
    };
  }

  connect();
})();
