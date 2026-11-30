// The dashboard's side of the TV bridge (tv-app/bridge.js in the IPK).
// Inside the TV app, tv.available turns true and the calls reach the TV;
// in a normal browser they reject, so the page works the same elsewhere.
//
//   tv.launch("netflix")      open an app by its webOS id
//   tv.input("HDMI_4")        switch to an input
//   tv.toast("Washer done")   on-screen message
//   tv.apps()                 [{ id, title }] of installed apps
//   tv.exit()                 close the dashboard app
(function () {
  var next = 1;
  var waiting = {};
  var shellOrigin = null;

  var tv = {
    available: false,
    appId: null,
    launch: function (id, params) { return call("launch", { id: id, params: params }); },
    input: function (id) { return call("input", { id: id }); },
    toast: function (message) { return call("toast", { message: message }); },
    apps: function () { return call("apps"); },
    exit: function () { return call("exit"); },
  };

  function call(action, params) {
    if (!tv.available) return Promise.reject(new Error("not inside the TV app"));
    return new Promise(function (resolve, reject) {
      var id = next++;
      waiting[id] = { resolve: resolve, reject: reject };
      window.parent.postMessage({ type: "tv-bridge", id: id, action: action, params: params || {} }, shellOrigin);
      setTimeout(function () {
        if (waiting[id]) { delete waiting[id]; reject(new Error("TV did not answer")); }
      }, 10000);
    });
  }

  window.addEventListener("message", function (e) {
    var msg = e.data;
    if (e.source !== window.parent || window.parent === window) return;
    if (!msg || msg.type !== "tv-bridge") return;
    if (msg.event === "ready") {
      shellOrigin = e.origin;
      tv.available = true;
      tv.appId = msg.appId;
      document.documentElement.classList.add("in-tv-app");
      return;
    }
    var w = waiting[msg.id];
    if (!w || e.origin !== shellOrigin) return;
    delete waiting[msg.id];
    msg.ok ? w.resolve(msg.result) : w.reject(new Error(msg.error));
  });

  window.tv = tv;
})();
