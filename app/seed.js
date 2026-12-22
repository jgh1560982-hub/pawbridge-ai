/* PawBridge AI — 100% synthetic seed data. No real people, animals, shelters or payments. */
(function () {
  const SAMPLES = [
    {
      id: "s1",
      chip: { en: "🐶 Injured dog · English note", ko: "🐶 다친 강아지 · 영어 메모" },
      lang: "en",
      text: "Found a small brown dog near the morning market in Shah Alam — limping, looks like he was hit by a motorbike. Very friendly. Needs a vet check and maybe an X-ray. Called him Mochi."
    },
    {
      id: "s2",
      chip: { en: "🐱 3 kittens · Korean note", ko: "🐱 새끼 고양이 3마리 · 한국어 메모" },
      lang: "ko",
      text: "어제 밤 우리 동네 상가 뒤에서 새끼 고양이 3마리를 발견했어요. 아직 분유를 먹어야 해요. 사료랑 예방접종이 필요해요. 엄마 고양이 이름은 루나예요."
    },
    {
      id: "s3",
      chip: { en: "🐶 Scared pup · Korean note", ko: "🐶 겁먹은 강아지 · 한국어 메모" },
      lang: "ko",
      text: "새벽에 공원에서 다리를 다친 강아지를 구조했어요. 피가 나고 걸음을 잘 못 걸어요. 수술이 필요할 것 같아요. 이름은 코코예요."
    }
  ];

  // Fictional shelters / rescuers
  const SHELTERS = {
    sunshine: { en: "Sunshine Paws Rescue", ko: "Sunshine Paws Rescue" },
    pawshearts: { en: "Paws & Hearts Shelter", ko: "Paws & Hearts Shelter" },
    kopi: { en: "Pak Man's Street Cats", ko: "Pak Man의 길고양이 돌봄" }
  };

  // Seed campaigns. `draft` is the editable studio campaign (starts from sample 1: Mochi).
  const CAMPAIGN_DEFS = [
    {
      id: "draft",
      isDraft: true,
      petName: "Mochi",
      species: "dog",
      avatar: 0,
      shelter: "Sunshine Paws Rescue",
      verified: true,
      need: "vet",
      urgency: 2,
      count: 1,
      goal: 650,
      daysTotal: 14,
      daysLeft: 5,
      flags: {
        micro_unit: 1, photo_face: 1, verified: 1, match_fund: 0, has_story: 1,
        share_plan: 0, is_cat: 0, first_timer: 0, evening_post: 0
      },
      match: { sponsor: "PawBank Community Fund", multiplier: 2, remaining: 100 }
    },
    {
      id: "luna",
      isDraft: false,
      petName: "Luna",
      species: "cat",
      avatar: 1,
      shelter: "Paws & Hearts Shelter",
      verified: true,
      need: "vaccination",
      urgency: 1,
      count: 3,
      goal: 480,
      daysTotal: 14,
      daysLeft: 9,
      flags: {
        micro_unit: 1, photo_face: 1, verified: 1, match_fund: 1, has_story: 1,
        share_plan: 1, is_cat: 1, first_timer: 0, evening_post: 0
      },
      match: { sponsor: "The Purrfect Café", multiplier: 2, remaining: 80 }
    },
    {
      id: "kopi",
      isDraft: false,
      petName: "Kopi",
      species: "cat",
      avatar: 2,
      shelter: "Pak Man's Street Cats",
      verified: false,
      need: "food",
      urgency: 1,
      count: 6,
      goal: 300,
      daysTotal: 10,
      daysLeft: 2,
      flags: {
        micro_unit: 1, photo_face: 0, verified: 0, match_fund: 0, has_story: 1,
        share_plan: 1, is_cat: 1, first_timer: 1, evening_post: 1
      },
      match: null
    }
  ];

  // Seed donations: [donor, amount, message, hoursAgo]
  const DONATION_DEFS = {
    draft: [
      ["Aisyah", 10, "Poor baby, get well soon! 💛", 66],
      ["Daniel Tan", 25, "Thank you for rescuing him.", 60],
      ["Nurul Huda", 5, "", 52],
      ["Jae-won Kim", 10, "모찌 힘내! 🐶", 47],
      ["Mei Ling", 25, "From my two cats to Mochi 🐾", 40],
      ["Hafiz", 10, "", 31],
      ["Siew Lan", 20, "Praying for a quick recovery.", 22],
      ["Arif", 12, "", 9],
      ["Farah", 20, "Keep us posted!", 3]
    ],
    luna: [
      ["Aina", 10, "For the little ones 💕", 120],
      ["Benjamin", 25, "", 96],
      ["Chloe", 10, "Thank you for helping Luna.", 80],
      ["Dinesh", 5, "", 70],
      ["Eun-ji", 20, "아기 고양이들 건강하게 자라렴 🐱", 55],
      ["Farid", 10, "", 44],
      ["Grace", 50, "Happy to help the three kittens.", 30],
      ["Hana", 12, "", 12]
    ],
    kopi: [
      ["Amir", 20, "For the street cats 🐾", 200],
      ["Bala", 25, "", 180],
      ["Chee Meng", 10, "", 170],
      ["Dewi", 15, "Keep feeding them!", 150],
      ["Farhana", 20, "", 130],
      ["Gopal", 10, "", 118],
      ["Hui Min", 20, "Thank you Pak Man!", 100],
      ["Irfan", 12, "", 90],
      ["Jasmine", 25, "", 80],
      ["Kumar", 10, "", 64],
      ["Lina", 20, "From my family.", 50],
      ["Muthu", 15, "", 40],
      ["Nora", 30, "For food and bowls.", 24],
      ["Omar", 14, "", 10],
      ["Priya", 30, "Almost there!", 4]
    ]
  };

  window.PB_SEED = { SAMPLES, SHELTERS, CAMPAIGN_DEFS, DONATION_DEFS };
})();
