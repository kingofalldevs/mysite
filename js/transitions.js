(function () {
  "use strict";

  var H2C_URL = "https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js";
  var CELL = 6;
  var DURATION = 1100;
  var WIND_ANGLE = -0.35;

  var loaded = false;
  var loading = false;
  var reducedMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function loadHtml2Canvas(callback) {
    if (loaded) {
      callback(true);
      return;
    }
    if (loading) {
      return;
    }
    loading = true;
    var script = document.createElement("script");
    script.src = H2C_URL;
    script.onload = function () {
      loaded = typeof window.html2canvas === "function";
      loading = false;
      if (loaded) callback(true);
    };
    script.onerror = function () {
      loading = false;
      callback(false);
    };
    document.head.appendChild(script);
  }

  function navigate(href) {
    window.location.href = href;
  }

  function erode(canvas, snapshot, done) {
    var ctx = canvas.getContext("2d");
    var cols = Math.ceil(canvas.width / CELL);
    var rows = Math.ceil(canvas.height / CELL);
    var windX = Math.cos(WIND_ANGLE);
    var windY = Math.sin(WIND_ANGLE);
    var span = Math.abs(windX) * cols + Math.abs(windY) * rows;
    var start = performance.now();

    // Deterministic per-cell noise so the dissolve looks organic but stable.
    var noise = function (col, row) {
      var n = Math.sin(col * 12.9898 + row * 78.233) * 43758.5453;
      return n - Math.floor(n);
    };

    function frame(now) {
      var t = Math.min(1, (now - start) / DURATION);
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      for (var row = 0; row < rows; row++) {
        for (var col = 0; col < cols; col++) {
          // Wind order: cells furthest downwind erode last.
          var d = (col * windX + row * windY) / span;
          if (d < 0) d = 0;
          var delay = d * 0.55 + noise(col, row) * 0.25;
          var local = (t - delay) / 0.45;
          if (local < 0) local = 0;
          if (local > 1) local = 1;

          var x = col * CELL;
          var y = row * CELL;

          if (local === 0) {
            ctx.drawImage(
              snapshot,
              x, y, CELL, CELL,
              x, y, CELL, CELL
            );
            continue;
          }
          if (local >= 1) continue;

          // Wind pushes the pixel up and to the right, with a little curl.
          var drift = local * local * CELL * 9;
          var wobble = Math.sin(local * Math.PI * 2 + noise(col, row) * 6.28) * CELL * 1.5;
          var dx = x + drift * windX + wobble * -windY;
          var dy = y + drift * windY + wobble * windX;

          ctx.globalAlpha = 1 - local;
          ctx.drawImage(
            snapshot,
            x, y, CELL, CELL,
            dx, dy, CELL, CELL
          );
        }
      }
      ctx.globalAlpha = 1;

      if (t < 1) {
        requestAnimationFrame(frame);
      } else {
        done();
      }
    }

    requestAnimationFrame(frame);
  }

  function startTransition(href) {
    if (reducedMotion || typeof window.html2canvas !== "function") {
      navigate(href);
      return;
    }

    window.html2canvas(document.body, {
      backgroundColor: "bisque",
      scale: 1,
      logging: false,
      useCORS: true
    }).then(function (snapshot) {
      var canvas = document.createElement("canvas");
      canvas.width = snapshot.width;
      canvas.height = snapshot.height;
      canvas.style.cssText =
        "position:fixed;inset:0;width:100vw;height:100vh;z-index:9999;pointer-events:none;";
      document.body.appendChild(canvas);

      var ctx = canvas.getContext("2d");
      ctx.drawImage(snapshot, 0, 0);

      erode(canvas, snapshot, function () {
        navigate(href);
      });
    }).catch(function () {
      navigate(href);
    });
  }

  document.addEventListener("click", function (event) {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
      return;
    }
    var link = event.target.closest ? event.target.closest("a[href]") : null;
    if (!link) return;

    var href = link.getAttribute("href");
    if (!href || href.charAt(0) === "#" || href.indexOf("://") !== -1 || href.indexOf("mailto:") === 0) {
      return;
    }
    if (link.target && link.target !== "_self") return;

    event.preventDefault();

    var samePage;
    try {
      samePage = new URL(href, window.location.href).pathname === window.location.pathname;
    } catch (e) {
      samePage = false;
    }
    if (samePage) {
      navigate(href);
      return;
    }

    loadHtml2Canvas(function (ok) {
      if (!ok) {
        navigate(href);
        return;
      }
      startTransition(href);
    });
  });
})();
