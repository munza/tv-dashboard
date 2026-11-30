// The TV side of the dashboard: shows it full screen, retries while the
// homelab is unreachable, and runs a fixed list of TV actions for it.
//
// Messages from the dashboard (public/tv.js), accepted only from its origin:
//   { type: "tv-bridge", id, action, params }
// Replies:
//   { type: "tv-bridge", id, ok: true, result } or { ..., ok: false, error }
// On every load the dashboard is told it runs inside the app:
//   { type: "tv-bridge", event: "ready", appId }
(function () {
  var APP_ID = "io.github.munza.tvdashboard";
  var url = (window.TV_DASHBOARD && window.TV_DASHBOARD.url) || "";
  var origin = url ? new URL(url).origin : "";
  var frame = document.getElementById("dashboard");
  var offline = document.getElementById("offline");

  // Luna service calls through the bridge every webOS web app has. Bridges
  // are kept until they answer, so they aren't garbage collected mid-call.
  var pending = [];
  function luna(uri, params) {
    return new Promise(function (resolve, reject) {
      if (typeof PalmServiceBridge === "undefined") return reject(new Error("not running on webOS"));
      var bridge = new PalmServiceBridge();
      pending.push(bridge);
      bridge.onservicecallback = function (msg) {
        pending.splice(pending.indexOf(bridge), 1);
        var res = {};
        try { res = JSON.parse(msg); } catch (e) {}
        if (res.returnValue === false) reject(new Error(res.errorText || "call failed"));
        else resolve(res);
      };
      bridge.call(uri, JSON.stringify(params || {}));
    });
  }

  // The only things the dashboard may ask the TV to do.
  var actions = {
    launch: function (p) {
      return luna("luna://com.webos.applicationManager/launch", { id: String(p.id), params: p.params || {} });
    },
    input: function (p) {
      var m = /^HDMI_?([1-4])$/i.exec(String(p.id));
      if (!m) return Promise.reject(new Error("unknown input " + p.id));
      return luna("luna://com.webos.applicationManager/launch", { id: "com.webos.app.hdmi" + m[1] });
    },
    toast: function (p) {
      return luna("luna://com.webos.notification/createToast", { message: String(p.message).slice(0, 200), sourceId: APP_ID });
    },
    apps: function () {
      return luna("luna://com.webos.applicationManager/listLaunchPoints", {}).then(function (r) {
        return (r.launchPoints || []).map(function (a) { return { id: a.id, title: a.title }; });
      });
    },
    exit: function () {
      window.close();
      return Promise.resolve(true);
    },
  };

  window.addEventListener("message", function (e) {
    var msg = e.data;
    if (e.origin !== origin || e.source !== frame.contentWindow) return;
    if (!msg || msg.type !== "tv-bridge" || !msg.action) return;
    var reply = function (body) {
      body.type = "tv-bridge";
      body.id = msg.id;
      frame.contentWindow.postMessage(body, origin);
    };
    var run = Object.prototype.hasOwnProperty.call(actions, msg.action) ? actions[msg.action] : null;
    if (!run) return reply({ ok: false, error: "action not allowed: " + msg.action });
    Promise.resolve()
      .then(function () { return run(msg.params || {}); })
      .then(function (result) { reply({ ok: true, result: result }); })
      .catch(function (err) { reply({ ok: false, error: String((err && err.message) || err) }); });
  });

  frame.addEventListener("load", function () {
    frame.contentWindow.postMessage({ type: "tv-bridge", event: "ready", appId: APP_ID }, origin);
  });

  // Show the dashboard once the homelab answers; until then, retry.
  function reachable() {
    var ctrl = new AbortController();
    var timer = setTimeout(function () { ctrl.abort(); }, 4000);
    return fetch(url + "/health", { mode: "no-cors", cache: "no-store", signal: ctrl.signal })
      .then(function () { return true; }, function () { return false; })
      .finally(function () { clearTimeout(timer); });
  }

  function show() {
    reachable().then(function (ok) {
      if (ok) {
        offline.hidden = true;
        frame.hidden = false;
        frame.src = url + "/?t=" + Date.now();
        frame.focus();
      } else {
        frame.hidden = true;
        offline.hidden = false;
        setTimeout(show, 5000);
      }
    });
  }

  // Opened again while already running (e.g. by the TV-on automation): reload.
  document.addEventListener("webOSRelaunch", show);
  // Keep remote keys going to the dashboard if focus drifts to the shell.
  window.addEventListener("focus", function () { if (!frame.hidden) frame.focus(); });
  // Back on the offline screen leaves the app.
  document.addEventListener("keydown", function (e) {
    if (e.keyCode === 461 && !offline.hidden) window.close();
  });

  if (!url) {
    offline.hidden = false;
    offline.firstElementChild.textContent = "No dashboard URL set";
    return;
  }
  show();
})();
