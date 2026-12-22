/* PawBridge AI — state, rendering and interactions. Classic script (works from file://). */
(function () {
  "use strict";
  const SEED = window.PB_SEED, E = window.PBEngine, M = window.PBModel, I = window.PBI18n;
  const STORAGE_KEY = "pawbridge.v1";
  const FLAG_KEYS = ["micro_unit", "photo_face", "verified", "match_fund", "has_story", "share_plan", "evening_post", "first_timer"];
  const STORY_LANGS = ["en", "bm", "ko"];
  const PRESETS = [1, 5, 10, 25];

  let state = null;
  const ui = { storyLang: "en", donateAmount: 10, pending: null, resetArmed: false, lastGuard: null, lastThankYouId: null, toastTimer: null };

  const $ = function (sel, root) { return (root || document).querySelector(sel); };
  const $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };
  function esc(s) {
    return String(s === undefined || s === null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function t(k, v) { return I.t(k, v); }
  function cap(s) { return String(s).charAt(0).toUpperCase() + String(s).slice(1); }
  function clampInt(v, lo, hi, fb) {
    const n = parseInt(v, 10);
    if (!isFinite(n)) return fb;
    return Math.max(lo, Math.min(hi, n));
  }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function fmtPts(x) { return x >= 10 ? String(Math.round(x)) : String(Math.round(x * 10) / 10); }
  function money2(n) { return "RM " + (Math.round(Number(n) * 100) / 100).toFixed(2); }

  // ------------------------------------------------------------------ state
  function freshState() {
    const now = Date.now();
    const campaigns = clone(SEED.CAMPAIGN_DEFS);
    const draft = campaigns.filter(function (c) { return c.isDraft; })[0];
    const parsed = E.parseRescueNote(SEED.SAMPLES[0].text);

    draft.petName = parsed.petName || draft.petName;
    draft.species = parsed.species || draft.species;
    draft.need = parsed.need || draft.need;
    draft.count = parsed.count || draft.count;
    draft.urgency = parsed.urgency;
    draft.goal = parsed.goal;
    draft.days = parsed.days;
    draft.daysTotal = 14;
    draft.daysLeft = 5;
    draft.flags.is_cat = draft.species === "cat" ? 1 : 0;
    draft.flags.micro_unit = 1;
    draft.flags.photo_face = 1;
    draft.flags.verified = 1;
    draft.flags.match_fund = 0;
    draft.flags.has_story = 1;
    draft.flags.share_plan = 0;
    draft.flags.first_timer = 0;
    draft.flags.evening_post = 0;
    draft.verified = true;
    draft.match = { sponsor: "PawBank Community Fund", multiplier: 2, remaining: 100 };
    draft.generatedKey = draft.petName + "|" + draft.species;

    campaigns.forEach(function (c) { if (!c.isDraft) c.days = c.daysTotal; });

    const donations = [];
    let seq = 1;
    campaigns.forEach(function (c) {
      (SEED.DONATION_DEFS[c.id] || []).forEach(function (row) {
        donations.push({
          id: "d" + (seq++), campaignId: c.id, donor: row[0], amount: row[1], message: row[2],
          ts: now - row[3] * 3600 * 1000, status: "verified", reasons: [], match: 0
        });
      });
    });

    return {
      v: 1, lang: "en", view: "build", storyLang: "en",
      note: SEED.SAMPLES[0].text, extract: parsed,
      campaigns: campaigns, donations: donations,
      activeCampaignId: "draft", seq: seq
    };
  }

  function loadState() {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      const s = JSON.parse(raw);
      if (!s || s.v !== 1 || !Array.isArray(s.campaigns) || !Array.isArray(s.donations)) return null;
      if (!s.campaigns.some(function (c) { return c.isDraft; })) return null;
      return s;
    } catch (e) { return null; }
  }
  function save() {
    try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (e) { /* ignore quota */ }
  }
  function draft() { return state.campaigns.filter(function (c) { return c.isDraft; })[0]; }
  function active() {
    return state.campaigns.filter(function (c) { return c.id === state.activeCampaignId; })[0] || draft();
  }
  function campaignById(id) { return state.campaigns.filter(function (c) { return c.id === id; })[0]; }

  // ------------------------------------------------------------------ toast & clipboard
  function toast(msg) {
    const el = $("#toast");
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(ui.toastTimer);
    ui.toastTimer = setTimeout(function () { el.classList.remove("show"); }, 3000);
  }
  function copyText(text, btn) {
    function done() {
      if (btn) {
        const old = btn.textContent;
        btn.textContent = t("copiedBtn");
        setTimeout(function () { btn.textContent = old; }, 1600);
      }
      toast(t("copied"));
    }
    function fallback() {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "readonly");
      ta.style.position = "fixed"; ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand("copy"); } catch (e) { /* ignore */ }
      document.body.removeChild(ta);
      done();
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done).catch(fallback);
    } else fallback();
  }

  // ------------------------------------------------------------------ static i18n
  function applyStaticText() {
    $$("[data-i18n]").forEach(function (el) { el.textContent = t(el.getAttribute("data-i18n")); });
    $$("[data-i18n-ph]").forEach(function (el) { el.setAttribute("placeholder", t(el.getAttribute("data-i18n-ph"))); });
    $("#langToggle").textContent = t("langButton");
    if (!ui.resetArmed) $("#resetDemo").textContent = t("resetDemo");
    document.documentElement.lang = state.lang;
  }

  // ------------------------------------------------------------------ rendering: studio
  function renderSampleChips() {
    $("#sampleChips").innerHTML = SEED.SAMPLES.map(function (s, i) {
      return '<button type="button" class="sample-chip" data-sample="' + i + '">' + esc(s.chip[state.lang] || s.chip.en) + "</button>";
    }).join("");
  }

  function renderFlagToggles() {
    const d = draft();
    $("#flagToggles").innerHTML = FLAG_KEYS.map(function (k) {
      const negative = (k === "first_timer");
      return '<label class="check-field ' + (negative ? "neg" : "pos") + '"><input type="checkbox" data-flag="' + k + '"' + (d.flags[k] ? " checked" : "") + "><span>" + esc(t("fl_" + k)) + "</span></label>";
    }).join("");
  }

  function writeDraftToForm() {
    const d = draft();
    $("#fPetName").value = d.petName || "";
    $("#fSpecies").value = d.species || "dog";
    $("#fNeed").value = d.need || "food";
    $("#fCount").value = d.count || 1;
    $("#fGoal").value = d.goal || 0;
    $("#fDays").value = d.days || 14;
    $("#fUrgency").value = String(d.urgency || 0);
    $("#fShelter").value = d.shelter || "";
    $("#noteInput").value = state.note || "";
  }

  function syncFormToDraft() {
    const d = draft();
    const name = ($("#fPetName").value || "").trim();
    if (name) d.petName = name;
    d.species = $("#fSpecies").value === "cat" ? "cat" : "dog";
    d.need = $("#fNeed").value;
    d.count = clampInt($("#fCount").value, 1, 12, d.count);
    d.goal = clampInt($("#fGoal").value, 10, 8000, d.goal);
    d.days = clampInt($("#fDays").value, 3, 60, d.days);
    d.urgency = clampInt($("#fUrgency").value, 0, 2, d.urgency);
    const sh = ($("#fShelter").value || "").trim();
    if (sh) d.shelter = sh;
    $$("#flagToggles input[data-flag]").forEach(function (cb) { d.flags[cb.dataset.flag] = cb.checked ? 1 : 0; });
    d.flags.is_cat = d.species === "cat" ? 1 : 0;
    if (d.flags.match_fund && !d.match) d.match = { sponsor: "PawBank Community Fund", multiplier: 2, remaining: 100 };
    d.verified = !!d.flags.verified;
  }

  function renderExtract() {
    const p = state.extract;
    const el = $("#extractPanel");
    if (!p || !p.ok) {
      el.innerHTML = '<p class="muted small">' + esc(t("extractEmpty")) + "</p>";
      return;
    }
    const chip = function (label, val) {
      return '<span class="ex-chip"><em>' + esc(label) + "</em><strong>" + esc(val) + "</strong></span>";
    };
    const needs = (p.needs || []).map(function (n) { return t("need" + cap(n)); }).join(" + ");
    let html = '<div class="eyebrow">' + esc(t("extractTitle")) + '</div><div class="extract-chips">';
    html += chip(t("extractSpecies"), p.species ? t("species" + cap(p.species)) : t("extractNone"));
    html += chip(t("extractCount"), p.count);
    html += chip(t("extractName"), p.petName || t("extractNone"));
    html += chip(t("extractNeeds"), needs || "—");
    html += chip(t("extractUrgency"), t("urgency" + p.urgency));
    html += chip(t("extractGoal"), E.rm(p.goal));
    html += chip(t("extractDays"), p.days + " " + t("daysShort"));
    html += "</div>";
    if (p.matched && p.matched.length) {
      html += '<div class="muted small">' + esc(t("extractMatched", { list: p.matched.join(", ") })) + "</div>";
    }
    html += '<div class="muted small">' + esc(t("extractHint")) + "</div>";
    el.innerHTML = html;
  }

  function bandLabel(b) { return t(b === "high" ? "bandHigh" : b === "mid" ? "bandMid" : "bandLow"); }

  function renderForecast() {
    const d = draft();
    const fc = M.predict(d);
    const dr = M.drivers(d);
    const sg = M.suggestions(d);
    const pct = Math.round(fc.p * 100);
    const b = M.band(fc.p);
    const C = 2 * Math.PI * 50;
    const W = window.PBRIDGE_MODEL;

    function driverRow(x) {
      let label;
      if (x.kind === "goal") label = t("fl_goal") + " (" + E.rm(d.goal) + ")";
      else if (x.kind === "days") label = t("fl_days") + " (" + d.days + " " + t("daysShort") + ")";
      else label = t("fl_" + x.key);
      const stateChip = x.kind === "flag" ? '<span class="mini-chip">' + (x.on ? "ON" : "OFF") + "</span>" : "";
      const w = Math.min(100, Math.abs(x.pts) * 3.5);
      const sign = x.pts >= 0 ? "+" : "−";
      const cls = x.pts >= 0 ? "pos" : "neg";
      return '<div class="driver ' + cls + '" data-driver="' + x.key + '"><div class="driver-label">' + esc(label) + " " + stateChip + '</div><div class="driver-bar"><i style="width:' + w + '%"></i></div><div class="driver-val">' + sign + fmtPts(Math.abs(x.pts)) + " " + esc(t("ptsSuffix")) + "</div></div>";
    }

    function sugBtn(s) {
      let label;
      if (s.kind === "flag") label = t("sugFlag", { label: t("fl_" + s.key), gain: fmtPts(s.gain) });
      else if (s.kind === "goal") label = t("sugGoal", { v: s.value, gain: fmtPts(s.gain) });
      else label = t("sugDays", { v: s.value, gain: fmtPts(s.gain) });
      return '<button type="button" class="sug-btn" data-apply-kind="' + s.kind + '" data-apply-key="' + esc(s.key) + '" data-apply-value="' + esc(s.value) + '"><span class="sug-icon">↑</span><span class="sug-label">' + esc(label) + '</span><span class="sug-apply">' + esc(t("apply")) + "</span></button>";
    }

    let html = "";
    html += '<div class="row space-between"><h2>' + esc(t("forecastTitle")) + '</h2><span class="model-chip">PawBridge Lite v1.0</span></div>';
    html += '<p class="muted small">' + esc(t("forecastSub")) + "</p>";
    html += '<div class="dial-row"><div class="dial">';
    html += '<svg viewBox="0 0 120 120" width="140" height="140" aria-hidden="true">';
    html += '<circle cx="60" cy="60" r="50" class="dial-bg"/>';
    html += '<circle cx="60" cy="60" r="50" class="dial-fg band-' + b + '" stroke-dasharray="' + C.toFixed(2) + '" stroke-dashoffset="' + (C * (1 - fc.p)).toFixed(2) + '" transform="rotate(-90 60 60)"/>';
    html += "</svg>";
    html += '<div class="dial-num"><strong data-testid="success-pct">' + pct + '%</strong><span class="band band-' + b + '">' + esc(bandLabel(b)) + "</span></div></div>";
    html += '<div class="dial-side"><div class="muted small">' + esc(t("successLabel")) + "</div><div class=\"dial-window\">" + esc(t("inDays", { days: d.days })) + "</div>";
    html += '<div class="kpi-row">';
    html += '<div class="kpi"><div class="kpi-label">' + esc(t("expRaised")) + '</div><div class="kpi-value" data-testid="exp-raised">' + E.rm(fc.expectedRaised) + "</div></div>";
    html += '<div class="kpi"><div class="kpi-label">' + esc(t("per100")) + '</div><div class="kpi-value" data-testid="per100">' + E.rm(fc.per100) + "</div></div>";
    html += "</div></div></div>";

    html += '<h3 class="sub-h">' + esc(t("driversTitle")) + "</h3>";
    html += '<p class="muted small">' + esc(t("driversHint")) + "</p>";
    html += '<div class="drivers">' + dr.slice(0, 6).map(driverRow).join("") + "</div>";

    html += '<h3 class="sub-h">' + esc(t("suggestionsTitle")) + "</h3>";
    html += '<p class="muted small">' + esc(t("suggestionsHint")) + "</p>";
    html += '<div class="suggestions">' + (sg.length ? sg.map(sugBtn).join("") : '<p class="muted small">' + esc(t("noSuggestions")) + "</p>") + "</div>";

    html += '<p class="muted small footnote">' + esc(t("forecastFootnote", { auc: W.success_model.test_auc.toFixed(3), brier: W.success_model.test_brier.toFixed(3) })) + "</p>";
    $("#forecastPanel").innerHTML = html;
  }

  function storyFactsLine(d) {
    const facts = [d.petName, t("species" + cap(d.species)), t("need" + cap(d.need)), t("urgency" + d.urgency), E.rm(d.goal), d.days + " " + t("daysShort")].join(" · ");
    return t("storyFacts", { facts: facts });
  }

  function renderStory() {
    const d = draft();
    const panel = $("#storyPanel");
    if (!d.flags.has_story) {
      panel.innerHTML = '<div class="card-head"><h2>' + esc(t("storyTitle")) + '</h2></div><p class="muted">' + esc(t("storyEmpty")) + "</p>";
      return;
    }
    const lang = ui.storyLang;
    const content = E.contentFor(d)[lang];
    const tabKey = { en: "storyTabEn", bm: "storyTabBm", ko: "storyTabKo" };
    let html = '<div class="row space-between story-head"><h2>' + esc(t("storyTitle")) + '</h2><span class="ai-badge">' + esc(t("storyBadge")) + "</span></div>";
    html += '<div class="story-tabs">' + STORY_LANGS.map(function (l) {
      return '<button type="button" class="seg' + (l === lang ? " active" : "") + '" data-story-lang="' + l + '">' + esc(t(tabKey[l])) + "</button>";
    }).join("") + "</div>";
    html += '<div class="story-box" data-testid="story-box"><h3 data-testid="story-title">' + esc(content.title) + "</h3>";
    html += content.paragraphs.map(function (p) { return "<p>" + esc(p) + "</p>"; }).join("");
    html += "</div>";
    html += '<div class="share-box"><div class="eyebrow">' + esc(t("shareLabel")) + '</div><div class="share-text" data-testid="story-caption">' + esc(content.caption) + "</div></div>";
    html += '<div class="row wrap story-actions"><button type="button" class="btn soft" data-copy-story="1">' + esc(t("copyStory")) + '</button><button type="button" class="btn soft" data-copy-story-caption="1">' + esc(t("copyShare")) + "</button></div>";
    html += '<p class="muted small">' + esc(storyFactsLine(d)) + "</p>";
    panel.innerHTML = html;
  }

  // ------------------------------------------------------------------ rendering: donor page
  function renderCampaignSwitch() {
    $("#campaignSwitch").innerHTML = state.campaigns.map(function (c) {
      return '<button type="button" class="pill' + (c.id === state.activeCampaignId ? " active" : "") + '" data-campaign-id="' + esc(c.id) + '">' + esc(c.petName) + (c.isDraft ? " · " + esc(t("draftTag")) : "") + "</button>";
    }).join("");
  }

  function renderCampaignPage() {
    const c = active();
    const tot = E.totals(state).perId[c.id] || { raised: 0, donors: 0, held: 0 };
    const pct = Math.min(100, Math.round((tot.raised / Math.max(1, c.goal)) * 100));
    const lang = state.lang;
    const content = E.contentFor(c)[lang];
    const budget = E.buildBudget(c.need, c.goal, lang);
    const matchOn = !!(c.flags.match_fund && c.match && c.match.remaining > 0);
    const ver = !!c.flags.verified;

    let html = '<div class="card cp-card">';
    html += '<div class="cp-hero"><div class="cp-avatar">' + E.petAvatar(c, 128) + "</div>";
    html += '<div class="cp-hero-text"><div class="badge-row">';
    html += '<span class="badge ' + (ver ? "verified" : "plain") + '">' + esc(t(ver ? "verifiedBadge" : "unverifiedBadge")) + "</span>";
    html += '<span class="badge urgency-' + c.urgency + '">' + esc(t("urgency" + c.urgency)) + "</span>";
    html += '<span class="badge days">' + esc(t("daysLeft", { n: c.daysLeft })) + "</span>";
    html += "</div>";
    html += '<h2 class="cp-name" data-testid="campaign-title">' + esc(content.title) + "</h2>";
    html += '<p class="muted small">' + esc(c.shelter || "") + "</p></div></div>";

    html += '<div class="progress" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + pct + '"><div class="progress-fill" data-testid="progress-fill" style="width:' + pct + '%"></div></div>';
    html += '<div class="cp-progress-row"><div><strong data-testid="campaign-raised">' + E.rm(tot.raised) + '</strong> <span class="muted">' + esc(t("raisedOf", { goal: Number(c.goal).toLocaleString("en-US") })) + "</span></div>";
    html += '<div class="muted small">' + pct + "% · " + esc(t("donorsCount", { n: tot.donors })) + "</div></div>";
    if (matchOn) {
      html += '<div class="match-banner" data-testid="match-banner">🎁 ' + esc(t("matchBanner", { mult: c.match.multiplier, rem: c.match.remaining, sponsor: c.match.sponsor })) + "</div>";
    }
    html += '<div class="cp-section"><h3>' + esc(t("storyHeading")) + "</h3>" + content.paragraphs.map(function (p) { return "<p>" + esc(p) + "</p>"; }).join("") + "</div>";
    html += '<div class="cp-section"><h3>' + esc(t("budgetHeading")) + '</h3><table class="budget-table"><tbody>';
    html += budget.map(function (b) { return '<tr><td>' + esc(b.label) + '</td><td class="muted pct-cell">' + b.pct + '%</td><td class="num">' + E.rm(b.amt) + "</td></tr>"; }).join("");
    html += '<tr class="total"><td>' + esc(t("checkoutTotal")) + '</td><td></td><td class="num">' + E.rm(c.goal) + "</td></tr></tbody></table>";
    html += '<p class="muted small">' + esc(t("budgetNote")) + "</p></div></div>";
    $("#campaignPage").innerHTML = html;
  }

  function updateDonateAmountUI() {
    const c = active();
    const micro = !!c.flags.micro_unit;
    const amt = Number(ui.donateAmount) || 0;
    $$("#donatePresets .amt-btn").forEach(function (b) {
      b.classList.toggle("active", Number(b.dataset.amount) === amt);
    });
    const hint = $("#donateAmountHint");
    if (amt > 0) {
      hint.textContent = E.rm(amt) + " — " + (micro ? E.meaningFor(c.need, amt, state.lang, true) : t("gift_" + (PRESETS.indexOf(amt) !== -1 ? amt : 10)));
    } else hint.textContent = "";
    const btn = $("#donateBtn");
    btn.textContent = amt > 0 ? t("donateBtn", { amt: Number(amt).toLocaleString("en-US") }) : t("donateBtnNoAmt");
  }

  function renderDonatePanel() {
    const c = active();
    const micro = !!c.flags.micro_unit;
    $("#donatePresets").innerHTML = PRESETS.map(function (a) {
      const meaning = micro ? E.meaningFor(c.need, a, state.lang, true) : t("gift_" + a);
      return '<button type="button" class="amt-btn" data-amount="' + a + '"><strong>RM ' + a + "</strong><span>" + esc(meaning) + "</span></button>";
    }).join("");
    const custom = $("#customAmount");
    custom.value = (PRESETS.indexOf(ui.donateAmount) === -1 && ui.donateAmount) ? ui.donateAmount : "";
    updateDonateAmountUI();
  }

  function renderDonorWall() {
    const c = active();
    const list = state.donations.filter(function (d) { return d.campaignId === c.id; }).sort(function (a, b) { return b.ts - a.ts; });
    const vCount = list.filter(function (d) { return d.status === "verified"; }).length;
    const hCount = list.filter(function (d) { return d.status === "held"; }).length;
    $("#guardStats").textContent = t("guardStats", { v: vCount, h: hCount });
    const micro = !!c.flags.micro_unit;

    if (!list.length) {
      $("#donorWall").innerHTML = '<p class="muted">' + esc(t("wallEmpty")) + "</p>";
      return;
    }
    $("#donorWall").innerHTML = list.slice(0, 40).map(function (d) {
      const held = d.status === "held";
      const meaning = held
        ? t("heldNote", { reasons: d.reasons.map(function (r) { return t("reason_" + r); }).join(", ") })
        : E.meaningFor(c.need, d.amount, state.lang, micro);
      let html = '<div class="wall-item' + (held ? " held" : "") + '" data-donation-id="' + esc(d.id) + '" data-status="' + esc(d.status) + '">';
      html += '<div class="wall-avatar">' + esc((d.donor || "?").slice(0, 1).toUpperCase()) + "</div>";
      html += '<div class="wall-body"><div class="wall-top"><strong>' + esc(d.donor) + "</strong>";
      html += '<span class="wall-amt">' + E.rm(d.amount) + (d.match ? ' <em class="match-chip">' + esc(t("matchChip", { m: d.match })) + "</em>" : "") + "</span>";
      html += '<span class="wall-time">' + esc(E.timeAgo(d.ts, state.lang)) + "</span></div>";
      if (d.message) html += '<div class="wall-msg">“' + esc(d.message) + "”</div>";
      html += '<div class="wall-meta"><span class="chip ' + (held ? "chip-held" : "chip-ok") + '">' + esc(t(held ? "heldChip" : "verifiedChip")) + '</span><span class="muted small">' + esc(meaning) + "</span></div>";
      html += "</div></div>";
      return html;
    }).join("");
  }

  function renderShareKit() {
    const c = active();
    $("#shareKitCaption").textContent = E.contentFor(c)[state.lang].caption;
  }

  // ------------------------------------------------------------------ rendering: PawDuty
  function renderAssistant() {
    const tot = E.totals(state);
    const d = draft();
    const fc = M.predict(d);
    const sg = M.suggestions(d);
    const avgP = state.campaigns.reduce(function (s, c) {
      return s + M.predict({ goal: c.goal, days: c.isDraft ? c.days : Math.max(1, c.daysLeft), urgency: c.urgency, flags: c.flags }).p;
    }, 0) / Math.max(1, state.campaigns.length);

    function stat(label, val, testid) {
      return '<div class="stat"><div class="stat-label">' + esc(label) + '</div><div class="stat-value"' + (testid ? ' data-testid="' + testid + '"' : "") + ">" + esc(val) + "</div></div>";
    }
    $("#assistantStats").innerHTML =
      stat(t("statActive"), state.campaigns.length, "stat-active") +
      stat(t("statRaised"), E.rm(tot.raised), "stat-raised") +
      stat(t("statDonors"), tot.donors, "stat-donors") +
      stat(t("statOdds"), Math.round(avgP * 100) + "%", "stat-odds");

    const actions = E.nextActions(state, fc, sg);
    $("#nextActions").innerHTML = actions.map(function (a) {
      let html = '<div class="action-item"><div class="action-icon">' + a.icon + "</div>";
      html += '<div class="action-body"><div class="action-title">' + esc(a.title) + '</div><div class="action-detail muted small">' + esc(a.detail) + "</div>";
      if (a.cta) {
        html += '<button type="button" class="btn soft small action-cta" data-action="' + esc(a.cta.action) + '"' + (a.cta.campaignId ? ' data-campaign-id="' + esc(a.cta.campaignId) + '"' : "") + ">" + esc(a.cta.label) + "</button>";
      }
      html += "</div></div>";
      return html;
    }).join("");

    const verified = state.donations.filter(function (x) { return x.status === "verified"; }).sort(function (a, b) { return b.ts - a.ts; }).slice(0, 4);
    if (!verified.length) {
      $("#thankYouPanel").innerHTML = '<p class="muted small">' + esc(t("noThanks")) + "</p>";
    } else {
      $("#thankYouPanel").innerHTML = verified.map(function (dn) {
        const c = campaignById(dn.campaignId) || draft();
        const text = E.thankYouFor(dn, c, state.lang);
        return '<div class="thanks-card' + (dn.id === ui.lastThankYouId ? " fresh" : "") + '"><div class="row space-between"><strong>' + esc(dn.donor) + '</strong><span class="muted small">' + E.rm(dn.amount) + " · " + esc(c.petName) + " · " + esc(E.timeAgo(dn.ts, state.lang)) + '</span></div><pre class="draft-box">' + esc(text) + '</pre><button type="button" class="btn soft small" data-copy-thanks="' + esc(dn.id) + '">' + esc(t("copy")) + "</button></div>";
      }).join("");
    }

    $("#digestBox").textContent = E.digestFor(state, state.lang);

    const rows = state.donations.slice().sort(function (a, b) { return b.ts - a.ts; }).slice(0, 12).map(function (dn) {
      const c = campaignById(dn.campaignId) || draft();
      const held = dn.status === "held";
      const meaning = held
        ? dn.reasons.map(function (r) { return t("reason_" + r); }).join(", ")
        : E.meaningFor(c.need, dn.amount, state.lang, !!c.flags.micro_unit);
      return '<tr class="' + esc(dn.status) + '"><td class="muted small">' + esc(E.timeAgo(dn.ts, state.lang)) + "</td><td>" + esc(dn.donor) + "</td><td>" + esc(c.petName) + '</td><td class="num">' + E.rm(dn.amount) + '</td><td class="num">' + (dn.match ? "+" + E.rm(dn.match) : "—") + '</td><td><span class="chip ' + (held ? "chip-held" : "chip-ok") + '">' + esc(t(held ? "heldChip" : "verifiedChip")) + '</span></td><td class="muted small">' + esc(meaning) + "</td></tr>";
    }).join("");
    $("#ledgerPanel").innerHTML = '<div class="table-scroll"><table class="ledger"><thead><tr><th>' + esc(t("thTime")) + "</th><th>" + esc(t("thDonor")) + "</th><th>" + esc(t("thCampaign")) + "</th><th>" + esc(t("thAmount")) + "</th><th>" + esc(t("thMatch")) + "</th><th>" + esc(t("thStatus")) + "</th><th>" + esc(t("thMeaning")) + "</th></tr></thead><tbody>" + rows + "</tbody></table></div>";
  }

  // ------------------------------------------------------------------ rendering: model & trust
  function renderModel() {
    const W = window.PBRIDGE_MODEL;
    const sm = W.success_model, rm = W.raised_model, pm = W.per100_model;
    function metric(label, val) {
      return '<div class="metric"><div class="metric-label">' + esc(label) + '</div><div class="metric-val">' + val + "</div></div>";
    }
    $("#modelMetrics").innerHTML = '<div class="metric-grid">' +
      metric(t("mTestAuc"), sm.test_auc.toFixed(3)) +
      metric(t("mBaseAuc"), sm.baseline_goal_days_urgency_only.test_auc.toFixed(3)) +
      metric(t("mAcc"), (sm.test_accuracy_at_0_5 * 100).toFixed(1) + "%") +
      metric(t("mBrier"), sm.test_brier.toFixed(3)) +
      metric(t("mLogLoss"), sm.test_log_loss.toFixed(3)) +
      metric(t("mBaseBrier"), sm.baseline_constant.test_brier.toFixed(3)) +
      metric(t("mRaisedR2"), rm.test_r2_log.toFixed(3)) +
      metric(t("mRaisedMae"), E.rm(rm.test_mae_rm)) +
      metric(t("mRaisedBase"), E.rm(rm.baseline_constant_median_mae_rm)) +
      metric(t("mPerR2"), pm.test_r2.toFixed(3)) +
      metric(t("mPerMae"), E.rm(pm.test_mae_rm)) +
      metric(t("mRows"), W.n_train.toLocaleString("en-US") + " / " + W.n_test.toLocaleString("en-US")) +
      "</div>";

    let cal = '<table class="cal-table"><thead><tr><th>' + esc(t("calPred")) + "</th><th>" + esc(t("calObs")) + "</th><th>" + esc(t("calN")) + "</th></tr></thead><tbody>";
    cal += sm.calibration_deciles.map(function (c) {
      return "<tr><td>" + (c.predicted * 100).toFixed(1) + "%</td><td>" + (c.observed * 100).toFixed(1) + "%</td><td>" + c.n + "</td></tr>";
    }).join("");
    cal += "</tbody></table>";
    $("#calibrationTable").innerHTML = cal;

    const entries = Object.keys(sm.weights).map(function (k) { return { k: k, v: sm.weights[k] }; }).sort(function (a, b) { return b.v - a.v; });
    const maxAbs = Math.max.apply(null, entries.map(function (e) { return Math.abs(e.v); }));
    $("#weightsList").innerHTML = entries.map(function (e) {
      const w = Math.abs(e.v) / maxAbs * 50;
      const cls = e.v >= 0 ? "pos" : "neg";
      const bar = e.v >= 0
        ? '<span class="wbar-track"><i class="wbar ' + cls + '" style="left:50%;width:' + w + '%"></i></span>'
        : '<span class="wbar-track"><i class="wbar ' + cls + '" style="right:50%;width:' + w + '%"></i></span>';
      return '<div class="wrow"><span class="wkey">' + esc(e.k) + "</span>" + bar + '<span class="wval">' + (e.v >= 0 ? "+" : "−") + Math.abs(e.v).toFixed(2) + "</span></div>";
    }).join("");

    const flowKeys = ["flow1", "flow2", "flow3", "flow4", "flow5"];
    $("#fundFlow").innerHTML = flowKeys.map(function (k, i) {
      return '<div class="flow-step"><div class="flow-num">' + (i + 1) + '</div><div><div class="flow-title">' + esc(t(k + "_t")) + '</div><div class="muted small">' + esc(t(k + "_d")) + "</div></div></div>" + (i < flowKeys.length - 1 ? '<div class="flow-arrow">→</div>' : "");
    }).join("");

    let disc = "";
    for (let i = 1; i <= 6; i++) disc += "<li>" + esc(t("disc" + i)) + "</li>";
    $("#disclosureList").innerHTML = disc;
    let sim = "";
    for (let j = 1; j <= 3; j++) sim += "<li>" + esc(t("sim" + j)) + "</li>";
    $("#simList").innerHTML = sim;
  }

  function renderCost() {
    const inp = {
      activeUsers: Number($("#cActive").value) || 0,
      convPct: Number($("#cConv").value) || 0,
      avgDonation: Number($("#cAvg").value) || 0,
      matchUpliftPct: Number($("#cMatch").value) || 0,
      premPct: Number($("#cPrem").value) || 0,
      llm: $("#cLlm").checked
    };
    const out = E.costCalc(inp);
    $("#costOutputs").innerHTML =
      '<div class="cost-out-grid">' +
      '<div class="cost-out big"><div class="kpi-label">' + esc(t("oFunds")) + '</div><div class="kpi-value" data-testid="cost-funds">' + E.rm(out.funds) + "</div></div>" +
      '<div class="cost-out big"><div class="kpi-label">' + esc(t("oCost")) + '</div><div class="kpi-value" data-testid="cost-total">' + money2(out.cost) + "</div></div>" +
      '<div class="cost-out"><div class="kpi-label">' + esc(t("oPer100")) + '</div><div class="kpi-value" data-testid="cost-per100">' + money2(out.per100) + "</div></div>" +
      '<div class="cost-out"><div class="kpi-label">' + esc(t("oRatio")) + '</div><div class="kpi-value" data-testid="cost-ratio">' + out.ratioPct.toFixed(2) + "%</div></div>" +
      "</div>" +
      '<ul class="cost-breakdown">' +
      "<li><span>" + esc(t("oHosting")) + "</span><span>" + money2(out.hosting) + "</span></li>" +
      "<li><span>" + esc(t("oInference")) + "</span><span>" + money2(out.inference) + "</span></li>" +
      "<li><span>" + esc(t("oLlm")) + "</span><span>" + money2(out.llm) + "</span></li>" +
      "</ul>";
  }

  // ------------------------------------------------------------------ master render
  function renderAll() {
    applyStaticText();
    $$(".tab").forEach(function (b) {
      const on = b.dataset.view === state.view;
      b.classList.toggle("active", on);
      b.setAttribute("aria-selected", on ? "true" : "false");
    });
    $$(".view").forEach(function (v) { v.classList.toggle("active", v.dataset.view === state.view); });
    renderSampleChips();
    renderFlagToggles();
    writeDraftToForm();
    renderExtract();
    renderForecast();
    renderStory();
    renderCampaignSwitch();
    renderCampaignPage();
    renderDonatePanel();
    renderDonorWall();
    renderShareKit();
    renderAssistant();
    renderModel();
    renderCost();
    $("#checkoutModal").classList.add("hidden");
  }

  // ------------------------------------------------------------------ actions
  function switchView(v) {
    if (!v) return;
    state.view = v;
    save();
    renderAll();
    window.scrollTo(0, 0);
  }

  function applyParseToDraft(res) {
    const d = draft();
    if (res.species) d.species = res.species;
    if (res.petName) d.petName = res.petName;
    d.count = res.count;
    d.need = res.need;
    d.urgency = res.urgency;
    d.goal = res.goal;
    d.days = res.days;
    d.flags.micro_unit = 1;
    d.flags.is_cat = d.species === "cat" ? 1 : 0;
    d.flags.has_story = 0;
  }

  function analyzeNote() {
    const text = $("#noteInput").value || "";
    state.note = text;
    const res = E.parseRescueNote(text);
    if (!res.ok) {
      state.extract = null;
      save();
      renderExtract();
      toast(t("extractEmpty"));
      return;
    }
    applyParseToDraft(res);
    state.extract = res;
    save();
    renderAll();
  }

  function generateCampaign() {
    syncFormToDraft();
    const d = draft();
    const key = (d.petName || "") + "|" + d.species;
    if (d.generatedKey && d.generatedKey !== key) {
      state.donations = state.donations.filter(function (x) { return x.campaignId !== d.id; });
      d.daysLeft = d.days;
      if (d.match) d.match.remaining = 100;
    }
    d.generatedKey = key;
    d.flags.has_story = 1;
    d.daysTotal = Math.max(d.daysTotal || d.days, d.days);
    save();
    renderAll();
    toast(t("storyTitle") + " ✓");
  }

  function applySuggestion(kind, key, value) {
    const d = draft();
    if (kind === "flag" && key) {
      d.flags[key] = 1;
      if (key === "match_fund" && !d.match) d.match = { sponsor: "PawBank Community Fund", multiplier: 2, remaining: 100 };
      d.verified = !!d.flags.verified;
    } else if (kind === "goal") {
      d.goal = clampInt(value, 10, 8000, d.goal);
    } else if (kind === "days") {
      d.days = clampInt(value, 3, 60, d.days);
    }
    save();
    renderAll();
    toast(t("appliedToast"));
  }

  function openCheckout() {
    const c = active();
    const p = ui.pending;
    if (!p) return;
    const total = p.amount + p.match;
    $("#checkoutSummary").innerHTML =
      '<div class="sum-row"><span class="muted">' + esc(t("checkoutCampaign")) + "</span><strong>" + esc(c.petName) + "</strong></div>" +
      '<div class="sum-row"><span class="muted">' + esc(t("checkoutAmount")) + "</span><strong>" + E.rm(p.amount) + "</strong></div>" +
      '<div class="sum-row"><span class="muted">' + esc(t("checkoutMatch")) + "</span><strong>" + (p.match ? "+ " + E.rm(p.match) : "—") + "</strong></div>" +
      '<div class="sum-row total"><span>' + esc(t("checkoutTotal")) + "</span><strong>" + E.rm(total) + "</strong></div>";
    $("#checkoutModal").classList.remove("hidden");
  }
  function closeCheckout() {
    $("#checkoutModal").classList.add("hidden");
    ui.pending = null;
  }

  function onDonateClick() {
    const amt = Number(ui.donateAmount) || 0;
    if (!(amt > 0)) { toast(t("needChooseAmount")); return; }
    const name = ($("#donorName").value || "").trim();
    if (!name) { toast(t("needName")); $("#donorName").focus(); return; }
    const msg = ($("#donorMsg").value || "").trim();
    const c = active();
    let match = 0;
    if (c.flags.match_fund && c.match && c.match.remaining > 0 && amt <= 5000) {
      match = Math.min(Math.floor(amt * (Math.max(1, c.match.multiplier) - 1)), c.match.remaining);
    }
    ui.pending = { donor: name, message: msg, amount: amt, match: match };
    openCheckout();
  }

  function onConfirmDonate() {
    const p = ui.pending;
    if (!p) return;
    const c = active();
    const now = Date.now();
    const recent = state.donations.filter(function (d) { return d.campaignId === c.id && d.status === "verified"; }).sort(function (a, b) { return b.ts - a.ts; }).slice(0, 12);
    const g = E.kindnessGuard({ donor: p.donor, amount: p.amount, message: p.message, ts: now }, recent, now);

    let match = 0;
    if (g.status === "verified" && c.flags.match_fund && c.match && c.match.remaining > 0) {
      match = Math.min(Math.floor(p.amount * (Math.max(1, c.match.multiplier) - 1)), c.match.remaining);
      c.match.remaining -= match;
    }
    const d = { id: "d" + (state.seq++), campaignId: c.id, donor: p.donor, amount: p.amount, message: p.message, ts: now, status: g.status, reasons: g.reasons, match: match };
    state.donations.push(d);
    ui.lastGuard = { status: g.status, reasons: g.reasons };
    ui.lastThankYouId = g.status === "verified" ? d.id : ui.lastThankYouId;
    save();
    closeCheckout();
    $("#donorMsg").value = "";
    renderAll();
    toast(g.status === "verified" ? t("thankYouToast", { name: p.donor }) : t("heldToast"));
  }

  function fillSpamTest() {
    $("#donorName").value = "PromoBot";
    $("#donorMsg").value = "WIN a free prize now!!! Click here www.claim-now.example";
    ui.donateAmount = 5;
    const custom = $("#customAmount");
    custom.value = "";
    updateDonateAmountUI();
  }

  function toggleLang() {
    state.lang = state.lang === "en" ? "ko" : "en";
    I.setLang(state.lang);
    save();
    renderAll();
  }

  function resetFlow() {
    const btn = $("#resetDemo");
    if (!ui.resetArmed) {
      ui.resetArmed = true;
      btn.textContent = t("resetArm");
      btn.classList.add("armed");
      setTimeout(function () {
        ui.resetArmed = false;
        const b = $("#resetDemo");
        if (b) { b.textContent = t("resetDemo"); b.classList.remove("armed"); }
      }, 3500);
      return;
    }
    try { window.localStorage.removeItem(STORAGE_KEY); } catch (e) { /* ignore */ }
    state = freshState();
    I.setLang(state.lang);
    ui.storyLang = "en"; ui.donateAmount = 10; ui.pending = null; ui.lastGuard = null; ui.lastThankYouId = null; ui.resetArmed = false;
    closeCheckout();
    $("#donorName").value = ""; $("#donorMsg").value = "";
    renderAll();
    toast(t("resetDone"));
  }

  // ------------------------------------------------------------------ events
  function bindEvents() {
    document.addEventListener("click", function (ev) {
      const el = ev.target.closest ? ev.target.closest("button, [data-action]") : null;
      if (!el) return;

      // tabs
      if (el.classList.contains("tab")) { switchView(el.dataset.view); return; }

      // sample chips
      if (el.classList.contains("sample-chip")) {
        const s = SEED.SAMPLES[Number(el.dataset.sample)];
        if (s) {
          $("#noteInput").value = s.text;
          state.note = s.text;
          analyzeNote();
        }
        return;
      }

      // forecast suggestion
      if (el.classList.contains("sug-btn")) {
        applySuggestion(el.dataset.applyKind, el.dataset.applyKey, el.dataset.applyValue);
        return;
      }

      // story language tabs
      if (el.dataset.storyLang) {
        ui.storyLang = el.dataset.storyLang;
        state.storyLang = ui.storyLang;
        save();
        renderStory();
        return;
      }

      // copy buttons
      if (el.dataset.copyStory) {
        const c = E.contentFor(draft())[ui.storyLang];
        copyText(c.title + "\n\n" + c.paragraphs.join("\n\n"), el);
        return;
      }
      if (el.dataset.copyStoryCaption) {
        copyText(E.contentFor(draft())[ui.storyLang].caption, el);
        return;
      }
      if (el.dataset.copyThanks) {
        const dn = state.donations.filter(function (x) { return x.id === el.dataset.copyThanks; })[0];
        if (dn) {
          const c = campaignById(dn.campaignId) || draft();
          copyText(E.thankYouFor(dn, c, state.lang), el);
        }
        return;
      }
      if (el.id === "copyShareBtn") {
        copyText(E.contentFor(active())[state.lang].caption, el);
        return;
      }
      if (el.id === "copyDigest") {
        copyText(E.digestFor(state, state.lang), el);
        return;
      }

      // campaign switch pills
      if (el.classList.contains("pill") && el.dataset.campaignId) {
        state.activeCampaignId = el.dataset.campaignId;
        ui.lastGuard = null;
        save();
        renderAll();
        return;
      }

      // donate presets
      if (el.classList.contains("amt-btn") && el.dataset.amount) {
        ui.donateAmount = Number(el.dataset.amount);
        const custom = $("#customAmount");
        custom.value = "";
        updateDonateAmountUI();
        return;
      }

      // assistant CTA
      if (el.classList.contains("action-cta")) {
        const act = el.dataset.action;
        if (act === "campaign") {
          if (el.dataset.campaignId) state.activeCampaignId = el.dataset.campaignId;
          switchView("campaign");
        } else if (act === "build") {
          switchView("build");
        } else if (act === "thanks") {
          const card = $(".thanks-card");
          if (card) card.scrollIntoView({ behavior: "smooth", block: "center" });
        }
        return;
      }
    });

    // static buttons
    $("#langToggle").addEventListener("click", toggleLang);
    $("#resetDemo").addEventListener("click", resetFlow);
    $("#analyzeBtn").addEventListener("click", analyzeNote);
    $("#generateBtn").addEventListener("click", generateCampaign);
    $("#donateBtn").addEventListener("click", onDonateClick);
    $("#confirmDonate").addEventListener("click", onConfirmDonate);
    $("#cancelDonate").addEventListener("click", closeCheckout);
    $("#spamTestBtn").addEventListener("click", fillSpamTest);
    $("#checkoutModal").addEventListener("click", function (ev) { if (ev.target === $("#checkoutModal")) closeCheckout(); });
    document.addEventListener("keydown", function (ev) { if (ev.key === "Escape") closeCheckout(); });

    // note input
    $("#noteInput").addEventListener("input", function () { state.note = $("#noteInput").value; });

    // studio form fields
    ["fPetName", "fSpecies", "fNeed", "fCount", "fGoal", "fDays", "fUrgency", "fShelter"].forEach(function (id) {
      const el = $("#" + id);
      const handler = function () {
        syncFormToDraft();
        save();
        renderForecast();
        renderStory();
      };
      el.addEventListener("input", handler);
      el.addEventListener("change", handler);
    });

    // flag toggles (delegated — they are re-rendered)
    $("#flagToggles").addEventListener("change", function (ev) {
      if (ev.target && ev.target.matches && ev.target.matches("input[data-flag]")) {
        syncFormToDraft();
        save();
        renderForecast();
        renderStory();
      }
    });

    // custom donation amount
    $("#customAmount").addEventListener("input", function () {
      const v = parseInt($("#customAmount").value, 10);
      ui.donateAmount = isFinite(v) && v > 0 ? Math.min(5000, v) : 0;
      updateDonateAmountUI();
    });

    // cost calculator inputs
    ["cActive", "cConv", "cAvg", "cMatch", "cPrem"].forEach(function (id) {
      $("#" + id).addEventListener("input", renderCost);
    });
    $("#cLlm").addEventListener("change", renderCost);
  }

  // ------------------------------------------------------------------ boot
  function init() {
    let loaded = null;
    try { loaded = loadState(); } catch (e) { loaded = null; }
    state = loaded || freshState();
    I.setLang(state.lang || "en");
    ui.storyLang = state.storyLang || "en";
    bindEvents();
    renderAll();
    window.PBApp = { getState: function () { return state; }, freshState: freshState };
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
