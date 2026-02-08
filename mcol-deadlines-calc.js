(function () {
  'use strict';

  var BANK_HOLIDAYS_URL = "https://www.gov.uk/bank-holidays.json";

  function pad2(n) { return (n < 10 ? "0" : "") + n; }

  function toYMD(d) {
    return d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate());
  }

  function formatDateUK(d) {
    var days = ["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"];
    var months = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
    return "4pm " + days[d.getDay()] + " " + pad2(d.getDate()) + " " + months[d.getMonth()] + " " + d.getFullYear();
  }

  function fromYMD(ymd) {
    var parts = String(ymd || "").split("-");
    if (parts.length !== 3) return null;
    var y = parseInt(parts[0], 10);
    var m = parseInt(parts[1], 10) - 1;
    var day = parseInt(parts[2], 10);
    if (!isFinite(y) || !isFinite(m) || !isFinite(day)) return null;
    return new Date(y, m, day, 12, 0, 0, 0);
  }

  function addDays(d, days) {
    var x = new Date(d.getTime());
    x.setDate(x.getDate() + days);
    return x;
  }

  function isWeekend(d) {
    var wd = d.getDay();
    return wd === 0 || wd === 6;
  }

  function nextWorkingDay(d, holidaySet) {
    var x = new Date(d.getTime());
    while (isWeekend(x) || holidaySet.has(toYMD(x))) {
      x = addDays(x, 1);
    }
    return x;
  }

  async function loadBankHolidaySet(regionKey) {
    var res = await fetch(BANK_HOLIDAYS_URL, { cache: "no-store" });
    if (!res.ok) throw new Error("Bank holidays fetch failed (HTTP " + res.status + ").");
    var data = await res.json();
    if (!data || !data[regionKey] || !Array.isArray(data[regionKey].events)) {
      throw new Error("Unexpected bank holidays data format.");
    }
    var set = new Set();
    for (var i = 0; i < data[regionKey].events.length; i++) {
      var ev = data[regionKey].events[i];
      if (ev && typeof ev.date === "string") set.add(ev.date);
    }
    return set;
  }

  function showErr(msg) {
    var err = document.getElementById("err");
    err.textContent = msg;
    err.style.display = "block";
  }

  function clearErr() {
    var err = document.getElementById("err");
    err.textContent = "";
    err.style.display = "none";
  }

  function showOut() {
    document.getElementById("out").style.display = "block";
  }

  function hideOut() {
    document.getElementById("out").style.display = "none";
  }

  function setText(id, d) {
    document.getElementById(id).textContent = formatDateUK(d);
  }

  // ============================
  // DROPDOWN DATE INPUT (ONLY)
  // ============================

  (function () {
    var displayEl = document.getElementById("issueDate");
    var wrapEl = document.getElementById("issueDateSafariWrap");
    var dayEl = document.getElementById("issueDay");
    var monthEl = document.getElementById("issueMonth");
    var yearEl = document.getElementById("issueYear");

    if (!displayEl || !wrapEl || !dayEl || !monthEl || !yearEl) return;

    wrapEl.style.display = "block";
    displayEl.style.display = "none";

    var monthNames = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];

    monthEl.innerHTML = "";
    for (var m = 1; m <= 12; m++) {
      var optM = document.createElement("option");
      optM.value = String(m);
      optM.textContent = monthNames[m - 1];
      monthEl.appendChild(optM);
    }

    var nowY = new Date().getFullYear();
    yearEl.innerHTML = "";
    var years = [nowY, nowY - 1];
    for (var i = 0; i < years.length; i++) {
      var optY = document.createElement("option");
      optY.value = String(years[i]);
      optY.textContent = String(years[i]);
      yearEl.appendChild(optY);
    }

    function daysInMonth(y, m) {
      return new Date(y, m, 0).getDate();
    }

    function repopulateDays() {
      var y = parseInt(yearEl.value, 10);
      var m = parseInt(monthEl.value, 10);
      var maxD = daysInMonth(y, m);
      var current = parseInt(dayEl.value || "1", 10);

      dayEl.innerHTML = "";
      for (var d = 1; d <= maxD; d++) {
        var optD = document.createElement("option");
        optD.value = String(d);
        optD.textContent = pad2(d);
        dayEl.appendChild(optD);
      }
      dayEl.value = String(Math.min(current, maxD));
    }

    function commit() {
      var y = parseInt(yearEl.value, 10);
      var m = parseInt(monthEl.value, 10);
      var d = parseInt(dayEl.value, 10);
      if (!y || !m || !d) return;
      displayEl.value = y + "-" + pad2(m) + "-" + pad2(d);
    }

    var today = new Date();
    yearEl.value = String(today.getFullYear());
    monthEl.value = String(today.getMonth() + 1);
    repopulateDays();
    dayEl.value = String(today.getDate());
    commit();

    yearEl.addEventListener("change", function () { repopulateDays(); commit(); });
    monthEl.addEventListener("change", function () { repopulateDays(); commit(); });
    dayEl.addEventListener("change", commit);

  })();

  // ============================
  // CALCULATION BUTTON
  // ============================

  document.getElementById("calcBtn").addEventListener("click", async function () {
    clearErr();
    hideOut();

    var issueStr = document.getElementById("issueDate").value;
    var regionKey = document.getElementById("region").value;

    if (!issueStr) {
      showErr("Enter the claim issue date.");
      return;
    }

    var issue = fromYMD(issueStr);
    if (!issue) {
      showErr("Invalid issue date.");
      return;
    }

    var btn = document.getElementById("calcBtn");
    btn.disabled = true;

    try {
      var holidays = await loadBankHolidaySet(regionKey);

      var service = addDays(issue, 5);

      var aosRaw = addDays(service, 14);
      var def14Raw = addDays(service, 14);
      var def28Raw = addDays(service, 28);

      var aos = nextWorkingDay(aosRaw, holidays);
      var def14 = nextWorkingDay(def14Raw, holidays);
      var def28 = nextWorkingDay(def28Raw, holidays);

      setText("svc", service);
      setText("aos", aos);
      setText("def14", def14);
      setText("def28", def28);

      showOut();
    } catch (e) {
      showErr((e && e.message) ? e.message : "Calculation failed.");
    } finally {
      btn.disabled = false;
    }
  });

})();
