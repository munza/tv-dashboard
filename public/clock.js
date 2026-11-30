// Keeps the server-rendered clock ticking, and scales the 1920×1080 stage
// to the viewport. Mirrors src/time.ts.
(function () {
  function parts(now, timeZone) {
    var out = {};
    new Intl.DateTimeFormat("en-GB", {
      timeZone: timeZone,
      hourCycle: "h23",
      weekday: "short",
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    })
      .formatToParts(now)
      .forEach(function (p) { out[p.type] = p.value; });
    var month = new Intl.DateTimeFormat("en-GB", { timeZone: timeZone, month: "2-digit" }).format(now);
    var asUtc = Date.UTC(+out.year, +month - 1, +out.day, +out.hour, +out.minute, +out.second);
    return {
      time: out.hour + ":" + out.minute,
      date: (out.weekday + " " + out.day + " " + out.month).toUpperCase(),
      day: out.weekday.toUpperCase(),
      ymd: out.year + "-" + month + "-" + out.day,
      offset: Math.round((asUtc - Math.floor(now.getTime() / 1000) * 1000) / 60000),
    };
  }

  function offsetLabel(minutes) {
    var abs = Math.abs(minutes);
    var m = abs % 60;
    return (minutes < 0 ? "−" : "+") + Math.floor(abs / 60) + "h" + (m ? String(m).padStart(2, "0") : "");
  }

  function set(root, part, text) {
    var el = root.querySelector('[data-part="' + part + '"]');
    if (el && el.textContent !== text) el.textContent = text;
    return el;
  }

  function tick() {
    var now = new Date();
    document.querySelectorAll(".clock").forEach(function (clock) {
      var here = parts(now, clock.dataset.tz);
      set(clock.querySelector(".clock-head"), "date", here.date);
      var big = clock.querySelector('.clock-time[data-part="time"]');
      if (big && big.textContent !== here.time) big.textContent = here.time;
      clock.querySelectorAll(".clock-zone").forEach(function (zone) {
        var there = parts(now, zone.dataset.tz);
        set(zone, "time", there.time);
        set(zone, "day", there.day).hidden = here.ymd === there.ymd;
        set(zone, "offset", offsetLabel(there.offset - here.offset));
      });
    });
    // Next tick just after the next whole second.
    setTimeout(tick, 1000 - (now.getTime() % 1000) + 20);
  }

  function fit() {
    var scale = Math.min(window.innerWidth / 1920, window.innerHeight / 1080);
    document.documentElement.style.setProperty("--scale", String(scale));
  }

  window.addEventListener("resize", fit);
  fit();
  tick();
})();
