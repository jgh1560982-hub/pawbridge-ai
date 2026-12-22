/* PawBridge AI — deterministic on-device "PawBridge Lite Engine":
 * rescue-note parser · multilingual story NLG · budget builder · Kindness Guard · PawDuty assistant · cost model.
 * No network calls. Everything here is rule/template based (transparent, zero marginal cost). */
(function () {
  function T(k, v) { return window.PBI18n.t(k, v); }
  function lang() { return window.PBI18n.getLang(); }

  // ------------------------------------------------------------------ need metadata
  const NEEDS = {
    food: {
      label: { en: "Food & supplies", ko: "사료·생필품", bm: "Makanan & bekalan" },
      short: { en: "good food and daily supplies", ko: "사료와 생필품", bm: "makanan dan bekalan harian" },
      outcome: { en: "a full belly", ko: "든든한 한 끼", bm: "perut yang kenyang" },
      baseGoal: 150,
      units: {
        en: { "1": "one meal", "5": "a day of food", "10": "two days of food", "25": "five days of food" },
        ko: { "1": "한 끼", "5": "하루치 사료", "10": "이틀치 사료", "25": "닷새치 사료" },
        bm: { "1": "satu hidangan", "5": "makanan sehari", "10": "makanan dua hari", "25": "makanan lima hari" }
      }
    },
    vaccination: {
      label: { en: "Vaccination & deworming", ko: "예방접종·구충", bm: "Vaksin & ubat cacing" },
      short: { en: "vaccination and deworming", ko: "예방접종과 구충", bm: "vaksin dan ubat cacing" },
      outcome: { en: "vaccines and protection", ko: "예방접종과 건강", bm: "vaksin dan perlindungan" },
      baseGoal: 240,
      units: {
        en: { "1": "one treat", "5": "a deworming tablet", "10": "the first vaccine dose", "25": "a vaccine course + check-up" },
        ko: { "1": "간식 하나", "5": "구충제 한 알", "10": "첫 백신 1회", "25": "백신 코스 + 진료" },
        bm: { "1": "satu snek", "5": "satu tablet ubat cacing", "10": "dos vaksin pertama", "25": "kursus vaksin + pemeriksaan" }
      }
    },
    vet: {
      label: { en: "Vet check & treatment", ko: "병원 진료·치료", bm: "Pemeriksaan & rawatan vet" },
      short: { en: "a vet check and treatment", ko: "병원 진료와 치료", bm: "pemeriksaan dan rawatan veterinar" },
      outcome: { en: "vet care", ko: "병원 치료", bm: "rawatan veterinar" },
      baseGoal: 380,
      units: {
        en: { "1": "one treat", "5": "bandage & antiseptic", "10": "one day of medication", "25": "a share of the consultation" },
        ko: { "1": "간식 하나", "5": "붕대와 소독약", "10": "하루치 약", "25": "진료비 한 몫" },
        bm: { "1": "satu snek", "5": "pembalut & antiseptik", "10": "ubat sehari", "25": "sebahagian kos konsultasi" }
      }
    },
    spay: {
      label: { en: "Spay / neuter", ko: "중성화 수술", bm: "Pembedahan kasi" },
      short: { en: "spay/neuter surgery and recovery care", ko: "중성화 수술과 회복 돌봄", bm: "pembedahan kasi dan penjagaan pemulihan" },
      outcome: { en: "spay/neuter surgery", ko: "중성화 수술", bm: "pembedahan kasi" },
      baseGoal: 280,
      units: {
        en: { "1": "one treat", "5": "a pain-relief dose", "10": "a share of the anaesthesia", "25": "a recovery care kit" },
        ko: { "1": "간식 하나", "5": "진통제 한 번", "10": "마취비 한 몫", "25": "회복 돌봄 키트" },
        bm: { "1": "satu snek", "5": "dos penahan sakit", "10": "sebahagian kos bius", "25": "kit penjagaan pemulihan" }
      }
    },
    emergency: {
      label: { en: "Emergency surgery", ko: "응급 수술", bm: "Pembedahan kecemasan" },
      short: { en: "emergency treatment and surgery", ko: "응급 치료와 수술", bm: "rawatan dan pembedahan kecemasan" },
      outcome: { en: "emergency surgery", ko: "응급 수술", bm: "pembedahan kecemasan" },
      baseGoal: 650,
      units: {
        en: { "1": "one treat", "5": "a share of the IV drip", "10": "one day of medicine", "25": "a share of the surgery kit" },
        ko: { "1": "간식 하나", "5": "수액 한 몫", "10": "하루치 약", "25": "수술 키트 한 몫" },
        bm: { "1": "satu snek", "5": "sebahagian drip IV", "10": "ubat sehari", "25": "sebahagian kit pembedahan" }
      }
    }
  };

  const BUDGETS = {
    food: [
      { pct: 60, label: { en: "Food (dry & wet)", ko: "사료 (건식·습식)", bm: "Makanan (kering & basah)" } },
      { pct: 20, label: { en: "Treats & supplements", ko: "간식·영양제", bm: "Snek & suplemen" } },
      { pct: 20, label: { en: "Bowls & daily supplies", ko: "밥그릇·생필품", bm: "Mangkuk & bekalan harian" } }
    ],
    vaccination: [
      { pct: 60, label: { en: "Vaccine doses", ko: "백신 접종", bm: "Dos vaksin" } },
      { pct: 25, label: { en: "Deworming", ko: "구충", bm: "Ubat cacing" } },
      { pct: 15, label: { en: "Vet consultation", ko: "수의사 진료", bm: "Konsultasi vet" } }
    ],
    vet: [
      { pct: 35, label: { en: "Consultation & exam", ko: "진찰·상담", bm: "Konsultasi & pemeriksaan" } },
      { pct: 45, label: { en: "Treatment & medicine", ko: "치료·약품", bm: "Rawatan & ubat" } },
      { pct: 20, label: { en: "X-ray / lab tests", ko: "엑스레이·검사", bm: "X-ray / ujian makmal" } }
    ],
    spay: [
      { pct: 65, label: { en: "Surgery", ko: "수술비", bm: "Pembedahan" } },
      { pct: 20, label: { en: "Anaesthesia", ko: "마취", bm: "Bius" } },
      { pct: 15, label: { en: "Recovery care", ko: "회복 돌봄", bm: "Penjagaan pemulihan" } }
    ],
    emergency: [
      { pct: 50, label: { en: "Emergency care", ko: "응급 처치", bm: "Rawatan kecemasan" } },
      { pct: 30, label: { en: "Surgery", ko: "수술", bm: "Pembedahan" } },
      { pct: 20, label: { en: "Medicines & follow-up", ko: "약품·재진", bm: "Ubat & susulan" } }
    ]
  };

  const AVATAR_PALETTES = [
    { bg: "#FFE3CF", fur: "#D98B4F", ear: "#B56B33", accent: "#E4572E" },
    { bg: "#E3F1FF", fur: "#F2C572", ear: "#D9A54C", accent: "#3B82C4" },
    { bg: "#E2F3EE", fur: "#8C8C8C", ear: "#6E6E6E", accent: "#1F8A70" },
    { bg: "#FDE7D9", fur: "#F4D3B8", ear: "#E0B592", accent: "#D97706" },
    { bg: "#EDE9FE", fur: "#6B7280", ear: "#4B5563", accent: "#7C3AED" }
  ];

  // ------------------------------------------------------------------ rescue-note parser
  const CAT_RE = /고양이|냥이|냥|야옹|\b(?:cat|cats|kitten|kittens|kitty|kitties|feline)\b/g;
  const DOG_RE = /강아지|댕댕|멍멍|(?:^|\s)개(?:가|를|는|한|두|세|네|다섯|\s|$|,)|\.\s*개\b|\b(?:dog|dogs|puppy|puppies|pup|pups|pooch|canine)\b/g;

  const NEED_PATTERNS = {
    strongEmergency: [
      /\bhit by (?:a |the )?(?:car|motorbike|bike|truck|vehicle|lorry)\b/i, /\bsurgery\b/i, /\bbleeding\b/i,
      /\bunconscious\b/i, /\bemergency\b/i, /\boperation\b/i,
      /피가/, /출혈/, /수술/, /긴급|응급/, /사고/, /(?:차|오토바이|자전거)에\s*(?:치|부딪)/
    ],
    emergency: [/긴급|응급/, /\baccident\b/i, /\bcritical\b/i],
    vet: [
      /\bvet\b/i, /\bveterinar\w*/i, /\bx-?ray\b/i, /\blimp(?:ing|s)?\b/i, /\binjur\w*/i, /\bsick\b/i,
      /\bfever\b/i, /\bvomit\w*/i, /\bwound\w*/i, /\btreatment\b/i, /\bcheck[- ]?up\b/i, /\bexam\b/i,
      /병원|진료|치료/, /다리를?\s*다친|다친|다쳐/, /아파|아픈|열이|구토/, /상처/, /걸음을?/
    ],
    vaccination: [/\bvaccin\w*/i, /\bimmuni[sz]\w*/i, /예방접종|백신/],
    spay: [/\bspay\w*/i, /\bneuter\w*/i, /\bneutering\b/i, /중성화/],
    food: [/\bfood\b/i, /\bfeed\b/i, /\bkibble\b/i, /\bmilk\b/i, /\bformula\b/i, /\bdeworm\w*/i, /사료/, /밥/, /분유/, /먹이/, /구충/]
  };

  function koreanParticleStrip(name) {
    return name.replace(/(예요|이에요|이야|야|이라는|이라고|라는|라고|이라서|라서|이는|이|가|은|는|을|를|도)$/u, "");
  }

  function parseRescueNote(raw) {
    const text = String(raw || "");
    const res = {
      ok: false, species: null, count: 1, petName: null, needs: [], need: null,
      urgency: 0, goal: null, days: null, matched: []
    };
    if (text.trim().length < 8) return res;

    // species
    const catHits = (text.match(CAT_RE) || []).length;
    const dogHits = (text.match(DOG_RE) || []).length;
    if (catHits === 0 && dogHits === 0) res.species = null;
    else res.species = catHits > dogHits ? "cat" : (dogHits > catHits ? "dog" : (catHits > 0 ? "cat" : null));

    // count
    const numWords = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, a: 1, an: 1 };
    const koNums = { "한": 1, "두": 2, "세": 3, "네": 4, "다섯": 5, "여섯": 6 };
    let count = null;
    let m;
    if ((m = text.match(/(\d+)\s*(?:마리\s*)?(?:kittens?|puppies?|pups?|cats?|dogs?)\b/i))) count = parseInt(m[1], 10);
    if (count === null && (m = text.match(/(?:고양이|강아지|새끼\s*(?:고양이|강아지)|마리)\s*(\d+)\s*마리?/))) count = parseInt(m[1], 10);
    if (count === null && (m = text.match(/(\d+)\s*마리/))) count = parseInt(m[1], 10);
    if (count === null && (m = text.match(/\b(one|two|three|four|five|six|seven|eight|nine|ten)\b\s+(?:little\s+|small\s+|stray\s+|baby\s+)?(?:kittens?|puppies?|pups?|cats?|dogs?)\b/i))) {
      count = numWords[m[1].toLowerCase()] || 1;
    }
    if (count === null && (m = text.match(/(한|두|세|네|다섯|여섯)\s*(?:마리|고양이|강아지)/))) count = koNums[m[1]] || 1;
    if (count === null) count = 1;
    res.count = Math.max(1, Math.min(12, count));

    // pet name
    const stop = ["the", "a", "an", "him", "her", "it", "maybe", "vet", "this", "that", "dog", "cat", "kitten", "kittens", "puppy", "puppies", "one", "little", "small"];
    let name = null;
    const namePatterns = [
      /\b(?:called|named)\s+(?:him|her|it|the \w+)?\s*([A-Z][a-zA-Z]{1,15})/i,
      /\bcalling\s+(?:him|her|the\s+(?:mum|mom|mother|mama|little\s+one|cat|kitten|dog|pup))\s+([A-Z][a-zA-Z]{1,15})/i,
      /\bname(?:'s| is)\s*([A-Z][a-zA-Z]{1,15})/i,
      /(?:이름은|이름이|이라고\s*불러|라고\s*불러|부르는)\s*([가-힣]{2,5})/
    ];
    for (let i = 0; i < namePatterns.length && !name; i++) {
      const mm = text.match(namePatterns[i]);
      if (!mm) continue;
      let cand = mm[1].trim();
      if (/[가-힣]/.test(cand)) cand = koreanParticleStrip(cand);
      if (cand.length < 2) continue;
      if (stop.indexOf(cand.toLowerCase()) !== -1) continue;
      name = cand.charAt(0).toUpperCase() + cand.slice(1);
    }
    res.petName = name;

    // needs + matched keywords
    function collect(list) {
      const out = [];
      list.forEach(function (re) {
        const g = new RegExp(re.source, re.flags.indexOf("g") === -1 ? re.flags + "g" : re.flags);
        let mm;
        while ((mm = g.exec(text)) !== null) {
          if (mm[0].trim()) out.push(mm[0].trim());
          if (mm.index === g.lastIndex) g.lastIndex++;
        }
      });
      return out;
    }
    const strong = collect(NEED_PATTERNS.strongEmergency);
    const emergencyHits = collect(NEED_PATTERNS.emergency);
    const vetHits = collect(NEED_PATTERNS.vet);
    const vacHits = collect(NEED_PATTERNS.vaccination);
    const spayHits = collect(NEED_PATTERNS.spay);
    const foodHits = collect(NEED_PATTERNS.food);

    const needs = [];
    const hasSurgeryWord = /수술|\bsurgery\b|\boperat(?:e|ion)\b/i.test(text);
    const hasBleedWord = /피가|출혈|\bbleeding\b|\bunconscious\b|응급|\bemergency\b/i.test(text);
    if (strong.length && (hasSurgeryWord || hasBleedWord)) needs.push("emergency");
    else if (strong.length && !vetHits.length) needs.push("emergency");
    if (vetHits.length) needs.push("vet");
    if (vacHits.length) needs.push("vaccination");
    if (spayHits.length) needs.push("spay");
    if (foodHits.length) needs.push("food");

    let need = needs[0] || null;
    if (!need) need = res.species === "cat" ? "food" : "vet";
    res.needs = needs.length ? needs : [need];
    res.need = need;

    // urgency
    if (strong.length || emergencyHits.length) res.urgency = 2;
    else if (vetHits.length || vacHits.length || spayHits.length) res.urgency = 1;
    else res.urgency = 0;
    // a plain "vet check" is not an emergency unless injury words exist
    if (res.urgency === 2 && need === "vet" && !/hit by|bleeding|surgery|피가|수술|응급|\bemergency\b|다친|다쳐/i.test(text) && !strong.length) res.urgency = 1;

    // goal & days
    const base = NEEDS[need].baseGoal;
    const urgencyMult = res.urgency === 2 ? (need === "emergency" ? 1.0 : 1.6) : (res.urgency === 1 ? 1.0 : 0.9);
    const countMult = 1 + 0.55 * (res.count - 1);
    res.goal = Math.max(50, Math.round((base * urgencyMult * countMult) / 10) * 10);
    res.days = res.urgency === 2 ? 7 : 14;

    // transparency list: unique matched phrases (max 6)
    const phrases = strong.concat(emergencyHits, vetHits, vacHits, spayHits, foodHits);
    const seen = {};
    phrases.forEach(function (p) {
      const k = p.toLowerCase();
      if (!seen[k] && res.matched.length < 6) { seen[k] = 1; res.matched.push(p); }
    });
    res.ok = true;
    return res;
  }

  // ------------------------------------------------------------------ story generation (template NLG, en/bm/ko)
  function babyWord(species, count, l) {
    if (l === "ko") return species === "cat" ? "아기 고양이" : "아기 강아지";
    if (l === "bm") return species === "cat" ? (count > 1 ? "anak kucing" : "anak kucing") : (count > 1 ? "anak anjing" : "anak anjing");
    return species === "cat" ? (count > 1 ? "kittens" : "kitten") : (count > 1 ? "puppies" : "puppy");
  }
  function petIcon(species) { return species === "cat" ? "🐱" : "🐶"; }
  function slugify(s) { return String(s || "pet").toLowerCase().replace(/[^a-z0-9가-힣]+/g, "-").replace(/^-|-$/g, "") || "pet"; }

  function titleFor(c, l) {
    const name = c.petName || (l === "ko" ? "이 아이" : "this little one");
    const count = Math.max(1, c.count || 1);
    const baby = babyWord(c.species, count, l);
    const shelter = c.shelter || "the rescue";
    if (l === "ko") {
      const koBaby = c.species === "cat" ? "고양이" : "강아지";
      if (c.need === "emergency") return `긴급: ${name}의 응급 수술을 함께 도와주세요`;
      if (c.need === "vet") return count > 1 ? `${name}와 ${baby} ${count}마리의 병원 치료를 도와주세요` : `${name}의 병원 치료, 함께해주세요`;
      if (c.need === "vaccination") return count > 1 ? `${name}와 ${baby} ${count}마리의 첫 예방접종을 도와주세요` : `${name}의 예방접종을 함께 도와주세요`;
      if (c.need === "spay") return `${name}의 중성화 수술을 함께 도와주세요`;
      return count > 1 ? `${name}와 ${koBaby} ${count}마리의 든든한 한 끼를 도와주세요` : `${name}의 든든한 한 끼를 함께해요`;
    }
    if (l === "bm") {
      if (c.need === "emergency") return `Segera: bantu ${name} dapatkan rawatan kecemasan`;
      if (c.need === "vet") return count > 1 ? `Bantu ${name} dan ${count} ${baby} dapatkan rawatan vet` : `Bantu ${name} dapatkan rawatan veterinar`;
      if (c.need === "vaccination") return count > 1 ? `Bantu ${name} dan ${count} ${baby} dapat vaksin pertama` : `Bantu ${name} dapat vaksin dan perlindungan`;
      if (c.need === "spay") return `Bantu ${name} jalani pembedahan kasi dengan selamat`;
      return count > 1 ? `Bantu ${name} pastikan ${count} ${baby} sentiasa kenyang` : `Bantu ${name} sentiasa kenyang`;
    }
    // en
    if (c.need === "emergency") return count > 1 ? `Urgent: help ${name} and ${count} ${baby} get emergency care` : `Urgent: help ${name} get emergency surgery`;
    if (c.need === "vet") return count > 1 ? `Help ${name} and ${count} ${baby} get vet care` : `Help ${name} get the vet care this ${baby} needs`;
    if (c.need === "vaccination") return count > 1 ? `Help ${name} and ${count} ${baby} get their first vaccines` : `Help ${name} get vaccinated and protected`;
    if (c.need === "spay") return `Help ${name} get spayed/neutered and recover safely`;
    return count > 1 ? `Help ${name} keep ${count} ${baby} well fed` : `Help ${name} keep a full belly`;
  }

  function paragraphsFor(c, l) {
    const name = c.petName || (l === "ko" ? "아이" : "this little one");
    const count = Math.max(1, c.count || 1);
    const baby = babyWord(c.species, count, l);
    const shelter = c.shelter || "the rescue";
    const need = NEEDS[c.need] || NEEDS.food;
    const goal = Number(c.goal) || 0;
    const u = c.urgency || 0;
    const units = need.units[l];
    const micro = !!(c.flags && c.flags.micro_unit);
    const verified = !!(c.flags && c.flags.verified);
    const p = [];

    if (l === "ko") {
      const groupSubj = count > 1 ? `${name}와 ${baby} ${count}마리가` : `${name}가`;
      if (u === 2) {
        p.push(`${groupSubj} ${shelter} 보호자에게 구조됐어요. 지금 필요한 건 ${need.label.ko} — 예상 비용은 RM${goal}입니다.`);
      } else if (u === 1) {
        p.push(`${groupSubj} 지금 ${shelter}의 보살핌을 받고 있어요. 다음 단계는 ${need.short.ko}이고, 예상 비용은 RM${goal}입니다.`);
      } else {
        p.push(`${groupSubj} 지금 ${shelter}의 보살핌을 받고 있어요. 필요한 건 ${need.short.ko} — 예상 비용은 RM${goal}입니다.`);
      }
      if (micro) {
        p.push(`모든 기부금은 100% ${count > 1 ? "아이들의" : name + "의"} 돌봄에 쓰여요. RM1 = ${units["1"]}, RM10 = ${units["10"]} — 기금 사용 내역은 이 페이지에서 투명하게 확인할 수 있어요.`);
      } else {
        p.push(`모든 기부금은 100% ${count > 1 ? "아이들의" : name + "의"} 돌봄에 쓰여요. 기금 사용 내역은 이 페이지에 공개하고, 구매 후에는 영수증을 올립니다.`);
      }
      const trust = verified ? `${shelter}는 PawBridge 인증 구조자이며, 기금은 영수증 확인 후 지급됩니다.` : `개인 구조자가 올린 캠페인이며, 치료가 진행되는 대로 사진과 영수증을 올립니다.`;
      const cta = u === 2 ? "치료는 모금이 닿는 즉시 시작됩니다." : "";
      p.push(`${trust} ${cta} 오늘 RM1, RM5, RM10이면 충분해요 — 10초면 끝나고, 외로운 구조가 ‘우리가 있잖아’라는 응원으로 바뀝니다.`);
      return p;
    }

    if (l === "bm") {
      const subj = count > 1 ? `${name} dan ${count} ${baby}` : name;
      if (u === 2) p.push(`${subj} diselamatkan oleh ${shelter}. Kini diperlukan ${need.short.bm} dengan segera — anggaran kos RM${goal}.`);
      else if (u === 1) p.push(`${subj} kini selamat bersama ${shelter}. Langkah seterusnya ialah ${need.short.bm}, dengan anggaran kos RM${goal}.`);
      else p.push(`${subj} kini selamat bersama ${shelter}. Keperluan utama ialah ${need.short.bm}, anggaran kos RM${goal}.`);
      if (micro) p.push(`Setiap ringgit ada peranannya — RM1 = ${units["1"]}, RM10 = ${units["10"]}. 100% sumbangan pergi terus untuk penjagaan ${count > 1 ? "mereka" : name}.`);
      else p.push(`100% sumbangan pergi terus untuk penjagaan ${count > 1 ? "mereka" : name}. Pecahan bajet dipaparkan di halaman ini dan resit dikongsi selepas setiap pembelian.`);
      const trust = verified ? `${shelter} ialah penyelamat disahkan di PawBridge; dana dilepaskan berdasarkan resit.` : `Dihantar oleh penyelamat individu — foto dan resit akan dikemas kini.`;
      p.push(`${trust} Boleh tak anda derma RM1, RM5 atau RM10 hari ini? Ia ambil masa sepuluh saat sahaja.`);
      return p;
    }

    // en
    const subj = count > 1 ? `${name} and the ${count} ${baby}` : name;
    if (u === 2) {
      p.push(`${subj} ${count > 1 ? "were" : "was"} rescued after a call to ${shelter}. ${count > 1 ? "They need" : "This " + baby + " needs"} ${need.short.en} right away — the estimated cost is RM${goal}.`);
    } else if (u === 1) {
      p.push(`${subj} ${count > 1 ? "are" : "is"} safe with ${shelter} now. The next step is ${need.short.en}${count > 1 ? " for all " + count : ""}, and the estimated cost is RM${goal}.`);
    } else {
      p.push(`${subj} ${count > 1 ? "are" : "is"} safe with ${shelter}. The immediate need is simple — ${need.short.en}${count > 1 ? " for all " + count : ""}, estimated at RM${goal}.`);
    }
    const whose = count > 1 ? "their" : name + "'s";
    if (micro) {
      p.push(`Every ringgit has a job — RM1 = ${units["1"]}, RM10 = ${units["10"]}. One hundred percent of every gift goes straight to ${whose} care.`);
    } else {
      p.push(`Every ringgit goes straight to ${whose} care — no middlemen. The budget is listed on this page, and receipts are posted after every purchase.`);
    }
    const trust = verified
      ? `${shelter} is a verified rescuer on PawBridge, and funds are released against receipts.`
      : `Posted by an individual rescuer — photos and receipts will be updated as care happens.`;
    p.push(`${trust} Can you chip in RM1, RM5 or RM10 today? It takes ten seconds — and it turns a lonely rescue into a crowd saying “we've got you”.`);
    return p;
  }

  function captionFor(c, l) {
    const name = c.petName || "pet";
    const icon = petIcon(c.species);
    const title = titleFor(c, l);
    const goal = Number(c.goal) || 0;
    const days = c.daysLeft !== undefined && c.daysLeft !== null ? c.daysLeft : c.days;
    const units = (NEEDS[c.need] || NEEDS.food).units[l];
    const url = "https://pawbridge.demo/c/" + slugify(name);
    if (l === "ko") {
      return `${icon} ${title}\n목표 RM${goal}${days ? " · " + days + "일 남음" : ""} · RM1 = ${units["1"]}\n모든 기부금은 영수증과 함께 공개됩니다 → ${url}`;
    }
    if (l === "bm") {
      return `${icon} ${title}\nRM${goal} diperlukan${days ? " · " + days + " hari lagi" : ""} · RM1 = ${units["1"]}\nSetiap ringgit ada resit → ${url}`;
    }
    return `${icon} ${title}\nRM${goal} needed${days ? " · " + days + " days left" : ""} · RM1 = ${units["1"]}\nEvery ringgit is receipted. Chip in → ${url}`;
  }

  function contentFor(c) {
    const story = {};
    ["en", "bm", "ko"].forEach(function (l) {
      story[l] = { title: titleFor(c, l), paragraphs: paragraphsFor(c, l), caption: captionFor(c, l) };
    });
    return story;
  }

  function buildBudget(need, goal, l) {
    const defs = BUDGETS[need] || BUDGETS.food;
    const g = Math.max(0, Math.round(Number(goal) || 0));
    let used = 0;
    return defs.map(function (d, i) {
      const amt = i === defs.length - 1 ? Math.max(0, g - used) : Math.round((g * d.pct) / 100);
      used += amt;
      return { label: d.label[l] || d.label.en, pct: d.pct, amt: amt };
    });
  }

  // ------------------------------------------------------------------ donation "meaning" labels
  const BILL = {
    food: { en: "food & supplies", ko: "사료·생필품", bm: "makanan & bekalan" },
    vaccination: { en: "vaccination plan", ko: "예방접종", bm: "pelan vaksin" },
    vet: { en: "vet bill", ko: "병원비", bm: "bil vet" },
    spay: { en: "surgery bill", ko: "수술비", bm: "bil pembedahan" },
    emergency: { en: "emergency bill", ko: "응급 치료비", bm: "bil kecemasan" }
  };

  function meaningFor(need, amount, l, microOn) {
    const nm = NEEDS[need] || NEEDS.food;
    const lang = l || "en";
    if (!microOn) {
      return lang === "ko" ? "따뜻한 마음" : (lang === "bm" ? "sumbangan ikhlas" : "a kind gift");
    }
    const units = nm.units[lang] || nm.units.en;
    const key = String(amount);
    if (units[key]) return units[key];
    if (need === "food") {
      return lang === "ko" ? amount + "끼" : (lang === "bm" ? amount + " hidangan" : amount + " meals");
    }
    const bill = (BILL[need] || BILL.food)[lang] || BILL[need].en;
    if (lang === "ko") return bill + "에 보탬";
    if (lang === "bm") return "sebahagian kos " + bill;
    return "a share of the " + bill;
  }

  // ------------------------------------------------------------------ Kindness Guard (anti-abuse, rule + score)
  function normMsg(s) { return String(s || "").toLowerCase().replace(/[^a-z0-9가-힣]+/g, " ").trim(); }
  function normName(s) { return String(s || "").toLowerCase().replace(/\s+/g, " ").trim(); }
  function jaccard(a, b) {
    const A = {}, B = {};
    a.split(" ").forEach(function (w) { if (w) A[w] = 1; });
    b.split(" ").forEach(function (w) { if (w) B[w] = 1; });
    const ka = Object.keys(A), kb = Object.keys(B);
    if (!ka.length || !kb.length) return 0;
    let inter = 0;
    ka.forEach(function (w) { if (B[w]) inter++; });
    return inter / (ka.length + kb.length - inter);
  }

  function kindnessGuard(d, recent, nowTs) {
    const reasons = [];
    let score = 0;
    const msg = String(d.message || "");
    const low = msg.toLowerCase();
    if (/https?:\/\/|www\.|\bt\.me\/|\.(?:com|net|org|xyz|top|shop|link|click|info|ru|biz)\b/i.test(low)) { reasons.push("link"); score += 2; }
    if (/\+?\d[\d\s\-]{7,}\d|@[a-z0-9_]{3,}|whatsapp|telegram|wa\.me/i.test(low)) { reasons.push("contact"); score += 1; }
    if (/free money|win a prize|win a prize|winner|claim now|click here|cheap pills|casino|crypto|slot|loan|viagra|giveaway|promo code|free gift|act now/i.test(low)) { reasons.push("spam_words"); score += 3; }
    if (Number(d.amount) > 5000) { reasons.push("large"); score += 1; }
    const nm = normMsg(msg);
    const isDup = recent.some(function (r) {
      const rn = normMsg(r.message);
      if (nm.length < 6 || rn.length < 6) return false;
      return nm === rn || jaccard(nm, rn) >= 0.8;
    });
    if (isDup) { reasons.push("duplicate"); score += 2; }
    const dn = normName(d.donor);
    const repeat = recent.some(function (r) { return normName(r.donor) === dn && (nowTs - r.ts) <= 10 * 60 * 1000; });
    if (repeat && !isDup && low.length > 0 && reasons.indexOf("link") === -1) { /* only informational */ }
    if (!Number.isFinite(Number(d.amount)) || Number(d.amount) <= 0) { reasons.push("invalid"); score += 5; }
    return { status: score >= 2 ? "held" : "verified", score: score, reasons: reasons };
  }

  // ------------------------------------------------------------------ thank-you drafts, digest, next actions
  function thankYouFor(d, c, l) {
    const name = c.petName || "this little one";
    const need = NEEDS[c.need] || NEEDS.food;
    const meaning = meaningFor(c.need, d.amount, l, !!(c.flags && c.flags.micro_unit));
    const shelter = c.shelter || "the rescue team";
    if (l === "ko") {
      return `${d.donor}님, 안녕하세요.\n\n${name}에게 RM${d.amount}를 보내 주셔서 진심으로 감사합니다. ${meaning} — 덕분에 ${name}의 ${need.outcome.ko}에 한 걸음 더 가까워졌어요.\n\n사용 후 사진과 영수증을 바로 보내드릴게요. 이런 마음 덕분에 구조가 따뜻한 결말을 맞이합니다.\n\n감사합니다.\n${shelter} 드림`;
    }
    if (l === "bm") {
      return `Hai ${d.donor},\n\nTerima kasih kerana menghantar RM${d.amount} untuk ${name}. ${meaning} — ${name} kini lebih dekat dengan ${need.outcome.bm}.\n\nKami akan kongsi foto dan resit sebaik sahaja ia digunakan. Terima kasih kerana peduli.\n\nYang ikhlas,\n${shelter}`;
    }
    return `Hi ${d.donor},\n\nThank you so much for your RM${d.amount} gift to ${name}. ${meaning} — ${name} is one step closer to ${need.outcome.en}.\n\nWe'll send a photo and the receipt as soon as it's used. People like you are why rescues like this get a happy ending.\n\nWith gratitude,\n${shelter}`;
  }

  function digestFor(state, l) {
    const camp = state.campaigns;
    const tot = totals(state);
    const now = Date.now();
    const week = state.donations.filter(function (d) { return d.status === "verified" && now - d.ts <= 7 * 24 * 3600 * 1000; });
    const weekSum = week.reduce(function (s, d) { return s + d.amount + (d.match || 0); }, 0);
    const weekDonors = {};
    week.forEach(function (d) { weekDonors[normName(d.donor)] = 1; });
    const held = state.donations.filter(function (d) { return d.status === "held"; }).length;
    const lines = [];
    const active = camp[0];
    if (l === "ko") {
      lines.push(`🐾 PawBridge 주간 임팩트`);
      lines.push(`• 이번 주 검증 기부 ${week.length}건 · RM${weekSum} (기부자 ${Object.keys(weekDonors).length}명)`);
      lines.push(`• 누적 모금 RM${tot.raised} · 기부 ${tot.donors}명 · 진행 캠페인 ${camp.length}개`);
      lines.push(`• ${active.petName}: RM${tot.perId[active.id].raised} / RM${active.goal} (${active.daysLeft}일 남음)`);
      lines.push(`• Kindness Guard 검토 대기 ${held}건`);
      lines.push(`모든 내역은 공개 장부에 기록됩니다. 함께해 주셔서 감사합니다!`);
      return lines.join("\n");
    }
    lines.push(`🐾 PawBridge weekly impact`);
    lines.push(`• ${week.length} verified gifts this week · RM${weekSum} from ${Object.keys(weekDonors).length} donors`);
    lines.push(`• RM${tot.raised} raised in total · ${tot.donors} donors · ${camp.length} active campaigns`);
    lines.push(`• ${active.petName}: RM${tot.perId[active.id].raised} of RM${active.goal} (${active.daysLeft} days left)`);
    lines.push(`• ${held} gift(s) held by Kindness Guard for review`);
    lines.push(`Every ringgit is on the public ledger. Thank you for showing up!`);
    return lines.join("\n");
  }

  function totalsOf(campaigns, donations) {
    const perId = {};
    const cBy = {};
    campaigns.forEach(function (c) { cBy[c.id] = c; perId[c.id] = { raised: 0, donors: 0, held: 0, shares: 0 }; });
    donations.forEach(function (d) {
      if (!perId[d.campaignId]) perId[d.campaignId] = { raised: 0, donors: 0, held: 0, shares: 0 };
      const c = cBy[d.campaignId];
      if (d.status === "verified") {
        perId[d.campaignId].raised += d.amount + (d.match || 0);
        perId[d.campaignId].donors += 1;
      } else if (d.status === "held") {
        perId[d.campaignId].held += 1;
      }
    });
    const totalRaised = campaigns.reduce(function (s, c) { return s + perId[c.id].raised; }, 0);
    const totalDonors = campaigns.reduce(function (s, c) { return s + perId[c.id].donors; }, 0);
    return { perId: perId, raised: totalRaised, donors: totalDonors };
  }
  function totals(state) { return totalsOf(state.campaigns, state.donations); }

  function nextActions(state, fcst, sug) {
    const out = [];
    const camp = state.campaigns;
    const tot = totals(state);
    const now = Date.now();
    const held = state.donations.filter(function (d) { return d.status === "held"; });
    const activeId = state.activeCampaignId;

    // 1) held gifts
    if (held.length) {
      out.push({
        icon: "🛡️", tag: "guard",
        title: T("act_held_title", { n: held.length }),
        detail: T("act_held_detail"),
        cta: { label: T("actionGoCampaign"), action: "campaign" }
      });
    }
    // 2) final stretch campaign (closest to deadline, still under goal)
    const urgent = camp.filter(function (c) {
      const t2 = tot.perId[c.id];
      return t2.raised < c.goal && c.daysLeft <= 7;
    }).sort(function (a, b) { return a.daysLeft - b.daysLeft; })[0];
    if (urgent) {
      const t2 = tot.perId[urgent.id];
      const pct = Math.min(100, Math.round((t2.raised / urgent.goal) * 100));
      out.push({
        icon: "⏳", tag: "stretch",
        title: T("act_final_title", { name: urgent.petName, pct: pct, days: urgent.daysLeft }),
        detail: T("act_final_detail"),
        cta: { label: T("actionGoCampaign"), action: "campaign", campaignId: urgent.id }
      });
    }
    // 3) forecast boost on the studio campaign
    const draft = camp.filter(function (c) { return c.isDraft; })[0];
    if (draft && sug && sug.length) {
      const s = sug[0];
      const what = s.kind === "flag" ? T("fl_" + s.key) : (s.kind === "goal" ? T("sugGoal", { v: s.value, gain: s.gain.toFixed(0) }) : T("sugDays", { v: s.value, gain: s.gain.toFixed(0) }));
      out.push({
        icon: "🚀", tag: "boost",
        title: T("act_boost_title", { name: draft.petName, gain: s.gain.toFixed(0) }),
        detail: T("act_boost_detail", { suggestion: what, gain: s.gain.toFixed(0) }),
        cta: { label: T("actionApply"), action: "build" }
      });
    }
    // 4) thank-you notes for gifts in the last 24h
    const fresh = state.donations.filter(function (d) { return d.status === "verified" && now - d.ts <= 24 * 3600 * 1000; });
    const freshDonors = {};
    fresh.forEach(function (d) { freshDonors[normName(d.donor)] = 1; });
    const freshCount = Object.keys(freshDonors).length;
    if (freshCount > 0) {
      out.push({
        icon: "💌", tag: "thanks",
        title: T("act_thanks_title", { n: freshCount }),
        detail: T("act_thanks_detail"),
        cta: { label: T("actionCopy"), action: "thanks" }
      });
    }
    // 5) share push for a lagging campaign with time left
    const lagging = camp.filter(function (c) { return c.daysLeft > 7 && tot.perId[c.id].raised / c.goal < 0.45; })
      .sort(function (a, b) { return tot.perId[a.id].raised / a.goal - tot.perId[b.id].raised / b.goal; })[0];
    if (lagging && out.length < 3) {
      const pct = Math.round((tot.perId[lagging.id].raised / lagging.goal) * 100);
      out.push({
        icon: "📣", tag: "share",
        title: T("act_share_title", { name: lagging.petName }),
        detail: T("act_share_detail", { name: lagging.petName, pct: pct, days: lagging.daysLeft }),
        cta: { label: T("actionGoCampaign"), action: "campaign", campaignId: lagging.id }
      });
    }
    if (!out.length) {
      out.push({ icon: "🌿", tag: "calm", title: T("act_calm_title"), detail: T("act_calm_detail") });
    }
    return out.slice(0, 3);
  }

  // ------------------------------------------------------------------ cost model (per month)
  function costCalc(i) {
    const active = Math.max(0, Number(i.activeUsers) || 0);
    const conv = Math.max(0, Number(i.convPct) || 0) / 100;
    const avg = Math.max(0, Number(i.avgDonation) || 0);
    const matchPct = Math.max(0, Number(i.matchUpliftPct) || 0) / 100;
    const premPct = Math.max(0, Number(i.premPct) || 0) / 100;
    const premiumPrice = 5; // RM per celebration page (Premium Feature Award hook)
    const donors = active * conv;
    const gifts = donors * avg;
    const match = gifts * matchPct;
    const premium = active * premPct * premiumPrice;
    const funds = gifts + match + premium;
    const hosting = 14; // RM10 static hosting (free tier headroom) + RM4 domain amortised
    const inference = 0; // runs in the donor's browser
    const llm = i.llm ? active * 0.35 * 0.02 : 0; // 35% create a story, RM0.02 per cached polish
    const cost = hosting + inference + llm;
    return {
      donors: donors, gifts: gifts, match: match, premium: premium, funds: funds,
      hosting: hosting, inference: inference, llm: llm, cost: cost,
      per100: funds > 0 ? (cost / funds) * 100 : 0,
      ratioPct: funds > 0 ? (cost / funds) * 100 : 0,
      costPer1000: active > 0 ? cost * (1000 / active) : 0,
      fundsPer1000: active > 0 ? funds * (1000 / active) : 0
    };
  }

  // ------------------------------------------------------------------ misc helpers
  function rm(n) {
    const v = Math.round(Number(n) || 0);
    return "RM " + v.toLocaleString("en-US");
  }
  function timeAgo(ts, l) {
    const s = Math.max(0, Math.floor((Date.now() - ts) / 1000));
    if (s < 60) return l === "ko" ? "방금" : "just now";
    if (s < 3600) return l === "ko" ? Math.floor(s / 60) + "분 전" : Math.floor(s / 60) + "m ago";
    if (s < 86400) return l === "ko" ? Math.floor(s / 3600) + "시간 전" : Math.floor(s / 3600) + "h ago";
    return l === "ko" ? Math.floor(s / 86400) + "일 전" : Math.floor(s / 86400) + "d ago";
  }

  // Cute inline SVG pet avatar (no external images).
  function petAvatar(c, size) {
    const pal = AVATAR_PALETTES[(c.avatar || 0) % AVATAR_PALETTES.length];
    const s = size || 96;
    const isCat = c.species === "cat";
    const earL = isCat
      ? `<path d="M22 36 L26 10 L48 26 Z" fill="${pal.fur}" stroke="${pal.ear}" stroke-width="3" stroke-linejoin="round"/>`
      : `<path d="M16 40 Q10 12 36 22 Q26 28 24 40 Z" fill="${pal.ear}"/>`;
    const earR = isCat
      ? `<path d="M74 36 L70 10 L48 26 Z" fill="${pal.fur}" stroke="${pal.ear}" stroke-width="3" stroke-linejoin="round"/>`
      : `<path d="M80 40 Q86 12 60 22 Q70 28 72 40 Z" fill="${pal.ear}"/>`;
    const cheeks = isCat ? "" : `<ellipse cx="26" cy="56" rx="7" ry="5" fill="${pal.ear}" opacity=".55"/><ellipse cx="70" cy="56" rx="7" ry="5" fill="${pal.ear}" opacity=".55"/>`;
    const whisk = isCat
      ? `<path d="M18 56 L6 52 M18 60 L6 62 M78 56 L90 52 M78 60 L90 62" stroke="${pal.ear}" stroke-width="2" stroke-linecap="round"/>`
      : "";
    return `<svg class="pet-avatar" width="${s}" height="${s}" viewBox="0 0 96 96" role="img" aria-label="${c.species === "cat" ? "cat" : "dog"} avatar">
      <circle cx="48" cy="48" r="46" fill="${pal.bg}"/>
      ${earL}${earR}
      <ellipse cx="48" cy="52" rx="30" ry="28" fill="${pal.fur}"/>
      ${cheeks}${whisk}
      <circle cx="37" cy="46" r="4.2" fill="#2B2118"/><circle cx="59" cy="46" r="4.2" fill="#2B2118"/>
      <circle cx="38.5" cy="44.5" r="1.4" fill="#fff"/><circle cx="60.5" cy="44.5" r="1.4" fill="#fff"/>
      <ellipse cx="48" cy="56" rx="5.5" ry="4" fill="#3B2A20"/>
      <path d="M48 60 Q44 66 40 63 M48 60 Q52 66 56 63" stroke="#3B2A20" stroke-width="2.2" fill="none" stroke-linecap="round"/>
      <circle cx="48" cy="86" r="4" fill="${pal.accent}"/>
    </svg>`;
  }

  window.PBEngine = {
    NEEDS: NEEDS, BUDGETS: BUDGETS, AVATAR_PALETTES: AVATAR_PALETTES,
    parseRescueNote: parseRescueNote,
    titleFor: titleFor, contentFor: contentFor, buildBudget: buildBudget,
    meaningFor: meaningFor, kindnessGuard: kindnessGuard,
    thankYouFor: thankYouFor, digestFor: digestFor,
    totals: totals, totalsOf: totalsOf, nextActions: nextActions,
    costCalc: costCalc, rm: rm, timeAgo: timeAgo, petAvatar: petAvatar,
    petIcon: petIcon, slugify: slugify
  };
})();
