/* PawBridge AI — browser-side inference for PawBridge Lite (weights embedded by model/train_model.py). */
(function () {
  const M = window.PBRIDGE_MODEL;
  const STD = M.standardization;
  const BINARY_FLAGS = ["micro_unit", "photo_face", "verified", "match_fund", "has_story", "share_plan", "is_cat", "first_timer", "evening_post"];

  function sigmoid(z) { return 1 / (1 + Math.exp(-z)); }

  function featureVec(c) {
    const f = c.flags || {};
    const x = {
      log_goal: (Math.log(Math.max(1, Number(c.goal) || 1)) - STD.log_goal_mean) / STD.log_goal_std,
      days: ((Number(c.days) || 14) - STD.days_mean) / STD.days_std,
      urgency: Math.max(0, Math.min(2, Number(c.urgency) || 0))
    };
    BINARY_FLAGS.forEach(function (k) { x[k] = f[k] ? 1 : 0; });
    return x;
  }

  function dot(w, x) {
    let s = 0;
    for (let i = 0; i < M.features.length; i++) {
      const k = M.features[i];
      s += (w[k] || 0) * (x[k] || 0);
    }
    return s;
  }

  function predict(c) {
    const x = featureVec(c);
    const logit = M.success_model.intercept + dot(M.success_model.weights, x);
    const p = sigmoid(logit);
    const raised = Math.expm1(M.raised_model.intercept + dot(M.raised_model.weights, x));
    const per100 = Math.expm1(M.per100_model.intercept + dot(M.per100_model.weights, x));
    return {
      p: p,
      logit: logit,
      expectedRaised: Math.max(0, raised),
      per100: Math.max(0, per100),
      x: x
    };
  }

  function band(p) {
    if (p >= 0.70) return "high";
    if (p >= 0.40) return "mid";
    return "low";
  }

  function cloneWith(c, patch) {
    const out = {
      goal: c.goal, days: c.days, urgency: c.urgency,
      flags: Object.assign({}, c.flags)
    };
    if (patch.goal !== undefined) out.goal = patch.goal;
    if (patch.days !== undefined) out.days = patch.days;
    if (patch.urgency !== undefined) out.urgency = patch.urgency;
    if (patch.flag) out.flags[patch.flag] = patch.flagValue;
    return out;
  }

  // "What moves your odds": signed percentage-point contribution of each factor.
  function drivers(c) {
    const base = predict(c).p;
    const out = [];
    BINARY_FLAGS.forEach(function (k) {
      const on = c.flags[k] ? 1 : 0;
      const altP = predict(cloneWith(c, { flag: k, flagValue: on ? 0 : 1 })).p;
      const pts = (on ? base - altP : base - altP);
      // on=1: base - p(off)  -> positive when the switch helps
      // on=0: base - p(on)   -> negative when turning it on would help
      out.push({ key: k, kind: "flag", on: on, pts: pts * 100 });
    });
    const pGoalTypical = predict(cloneWith(c, { goal: 300 })).p;
    const pDaysTypical = predict(cloneWith(c, { days: 14 })).p;
    out.push({ key: "goal", kind: "goal", pts: (base - pGoalTypical) * 100 });
    out.push({ key: "days", kind: "days", pts: (base - pDaysTypical) * 100 });
    out.sort(function (a, b) { return Math.abs(b.pts) - Math.abs(a.pts); });
    return out;
  }

  // "Boost your odds": counterfactual actions that would raise P(success).
  function suggestions(c) {
    const base = predict(c).p;
    const out = [];
    ["micro_unit", "photo_face", "match_fund", "has_story", "share_plan", "evening_post", "verified"].forEach(function (k) {
      if (c.flags[k]) return;
      const gain = (predict(cloneWith(c, { flag: k, flagValue: 1 })).p - base) * 100;
      if (gain >= 1.0) out.push({ kind: "flag", key: k, value: 1, gain: gain });
    });
    // Goal: smallest reduction (closest to the current goal) that buys at least ~2 points
    const goal = Number(c.goal) || 0;
    let bestGoal = null;
    [0.9, 0.8, 0.7, 0.6, 0.5].forEach(function (f) {
      if (bestGoal) return;
      const v = Math.max(50, Math.round((goal * f) / 10) * 10);
      if (v >= goal * 0.97) return;
      const gain = (predict(cloneWith(c, { goal: v })).p - base) * 100;
      if (gain >= 2.0) bestGoal = { kind: "goal", key: "goal", value: v, gain: gain };
    });
    if (bestGoal) out.push(bestGoal);
    // Days: shorter window helps small goals
    const days = Number(c.days) || 0;
    if (days > 14) {
      let bestDays = null;
      [14, 10, 7].forEach(function (v) {
        if (v >= days) return;
        const gain = (predict(cloneWith(c, { days: v })).p - base) * 100;
        if (gain >= 2.0 && bestDays === null) bestDays = { kind: "days", key: "days", value: v, gain: gain };
      });
      if (bestDays) out.push(bestDays);
    }
    out.sort(function (a, b) { return b.gain - a.gain; });
    return out.slice(0, 4);
  }

  window.PBModel = {
    predict: predict, drivers: drivers, suggestions: suggestions, band: band,
    featureVec: featureVec, BINARY_FLAGS: BINARY_FLAGS
  };
})();
