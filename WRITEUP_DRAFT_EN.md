# PawBridge AI — From a Rescue Message to a Funded Campaign in 60 Seconds

**PetFinder.my - AI Fur Good · Project Writeup (draft, ≤1,500 words)**

- Target awards: Main Track · **Budget Deployment** (near-zero cost) · Community Engagement · Premium Feature
- Live demo: https://jgh1560982-hub.github.io/pawbridge-ai/ · Code: https://github.com/jgh1560982-hub/pawbridge-ai · Kaggle Notebook: `[TO ADD — Kaggle 게시 후 URL]` · Video (≤3 min): https://youtu.be/lK2FziOIyM4

<!-- URL 상태 (2026-12-22 20:25 KST): GitHub 저장소 https://github.com/jgh1560982-hub/pawbridge-ai 와 라이브 데모 https://jgh1560982-hub.github.io/pawbridge-ai/ 는 아직 게시 전(HTTP 404)입니다 — 저장소를 아직 만들지 않았기 때문이며, github.com/new 에서 Public 저장소 `pawbridge-ai` 를 만든 뒤 `downloads/2026-12-22/deploy_all_3_github_pages.sh` 를 실행하면 라이브로 올라갑니다. 영상 https://youtu.be/lK2FziOIyM4 는 2026-12-22 20:13 KST에 유튜브 일부 공개(Unlisted)로 업로드됨 — 제출 전 Public 전환 필요. Kaggle Notebook 은 로컬 `notebook/pawbridge_ai_modeling.ipynb` 에만 있고 아직 Kaggle 에 게시하지 않았습니다. -->

## 1. The problem

PetFinder.my has listed 230,000+ animals and celebrated 89,000 adoptions — yet shelters and rescuers still struggle with the other half of rescue: money. A lonely "Donate Now" button leaves the stranger to guess what is needed, whether it is real, and how much to give. Rescuers, already exhausted by feeding and medicating, have no time to write stories, price a need or thank donors — and cannot afford AI tools that cost more to run than they raise.

PawBridge AI turns the messy note a rescuer types into a clear, verifiable campaign, then into donations, thank-yous and receipts. It is an add-on layer for PetFinder.my profiles and works on a phone in English, Bahasa Melayu and Korean.

## 2. What PawBridge does

The workflow comes from the entrant's six years turning messy care notes into case records at a group home: observation → structured record → next action, with a human reviewing before publishing.

1. **Campaign Studio.** A rescuer types what they saw in English or Korean — *"Found a small brown dog near the morning market, limping, hit by a motorbike. Called him Mochi."* An on-device parser extracts species, count, name, need, urgency, suggested goal and window. One tap generates the title, story, budget and WhatsApp caption in **English, Bahasa Melayu and Korean**. Template NLG uses only the form fields — it never invents a diagnosis or a price — and drafts are labelled "AI draft — review before publishing".
2. **Success Forecast (ML core).** PawBridge Lite predicts the chance of reaching the goal and expected RM raised, shows which factors move the odds (goal RM 610 = −19 pts; verified account +16 pts), and offers one-tap counterfactuals: *sponsor match (+17 pts)*, *share to 3 chats (+14 pts)*, *lower goal to RM 550 (+3.4 pts)* — 65% → 82% → 90% in three taps.
3. **Donor page with micro-gifts and Kindness Guard.** Donors give RM 1–25+ in one tap with concrete meanings ("RM 10 = one day of medication"), see the budget, sponsor-match banner and live donor wall. Kindness Guard scores each gift for abuse (links, contact details, spam words, duplicate messages, abnormal amounts) and holds flagged gifts out of totals with reason codes.
4. **PawDuty assistant.** Reads live campaign state and returns the next three best actions, personalised thank-you drafts, a weekly impact digest and a verified/held ledger.
5. **Premium celebration pages.** Pet owners pay RM 5 for a birthday or adoption-anniversary page that channels gifts to a shelter (Premium Feature hook).

## 3. Who pays, and how money reaches the animals

- **Donors** give micro-gifts via PetFinder.my's payment gateway (FPX / e-wallet / card) — simulated in the demo checkout modal; no real charge.
- **Sponsors** (local pet businesses) fund match pools ("matched 2× up to RM 100") — simulated; the balance decrements visibly.
- **Pet owners** pay RM 5 for a celebration page — simulated.
- **Payout:** donor → gateway → verified beneficiary ledger (gifts, matches, receipts per campaign) → weekly payout to the verified shelter/rescuer bank account against receipts — simulated. PetFinder.my hosts PawBridge as an add-on with 0% platform fee; gateway fees pass through.

Real, not simulated: note parsing, story generation, the three ML models and counterfactuals, Kindness Guard scoring, budgets, ledger arithmetic and the cost calculator. Accounts, logins, payouts and share links are simulated and labelled in-app.

**Social impact.** At 1,000 active users, 11% giving an average RM 22 puts about RM 3,000 a month into care that did not exist before — with no platform fee taken from it. Beyond money, rescuers get back the 30–60 minutes they would spend writing stories, pricing needs and chasing thank-yous, donors get receipts they can trust, and PetFinder.my accumulates structured outcome data (what was asked, what was given, what was spent) for its own programmes.

## 4. Data science and modeling

**Data.** No public fundraising dataset exists and scraping live PetFinder.my is forbidden. `model/train_model.py` generates **6,000 synthetic campaigns** from a documented DGP (seed 20270228; 4,800 train / 1,200 held-out). Features (12): standardized log goal, window days, urgency 0–2, and switches for micro-unit framing, face-and-eyes cover photo, verified account, sponsor match, story written, share plan, cat, first-time rescuer, evening launch. The feature set borrows from PetFinder.my's Pawpularity photo flags and Adoption Prediction metadata; no live page was queried or copied.

**Models.** Three small models, 4 KB of JSON weights, running in the browser in under 1 ms: logistic regression for **P(goal reached)** with Platt scaling on a 15% calibration slice; ridge for **expected RM raised** (log scale); ridge for **RM per 100 shares**.

**Validation** (held-out 1,200; reproduced in the public Kaggle Notebook):

| Metric | PawBridge Lite | Baseline |
| --- | --- | --- |
| ROC-AUC (success) | **0.789** | 0.693 goal+days+urgency only; 0.500 constant |
| Accuracy @ 0.5 | **71.3%** | — |
| Brier | **0.189** | 0.248 constant |
| Expected raised: R² / MAE | **0.35 / RM 92** | RM 121 constant median; RM 102 goal-only |
| Per 100 shares: R² / MAE | **0.39 / RM 70** | — |

Calibration deciles are shown in the notebook and in-app (63.6% predicted → 56.7% observed; 90.0% → 87.5%).

**Error analysis.** Three limits matter more than AUC. (1) All labels come from a synthetic DGP, so results prove the pipeline recovers our assumptions, not real-world lift. (2) Raised amount is harder than success/failure — R² 0.35 shows unobserved drivers (rescuer network, photo quality, timing, luck) dominate. (3) The synthetic mix may not reflect Malaysian giving. Plan: pilot with three shelters and 20 rescuers (opt-in, aggregated), retrain the same models on real outcomes, publish real AUC/Brier, and frame the forecast as decision support — never a guarantee.

## 5. Operating cost and margin (per 1,000 active users / month)

- **Funds raised:** 11% donor conversion × RM 22 average = RM 2,420 + 15% sponsor match (RM 363) + 4% premium pages × RM 5 (RM 200) ≈ **RM 2,983/month**.
- **Platform cost:** static hosting (free tier) + domain RM 4 = **RM 14**; inference **RM 0** (runs on the visitor's device); optional cached LLM polish ≈ RM 7/month if 35% of users create a story (≤ RM 0.02 each). **Total RM 14–21/month → 0.47–0.70% of funds raised (RM 0.47–0.70 per RM 100).**
- **Scaling:** 2,000 users ≈ RM 5,966 raised on the same RM 14 hosting (0.23%). No GPU, no vector database, no per-request API chain. Payment fees pass through. All assumptions are editable in the in-app cost calculator.

## 6. Functionality and reliability

Static HTML/CSS/JS, no build step, no external requests; runs from a local server or `file://`. EN/한국어 UI; story output EN/BM/KO; mobile-first (390 px, zero overflow). The Playwright suite (`tests/verify.py`) passes **197/197 checks** — parsing three notes, forecast counterfactuals, story languages, gift with 2× match, held spam and duplicate gifts, assistant, model card, cost calculator, persistence, reset, Korean-note flow, mobile and offline boot — with zero console errors.

## 7. AI usage and transparency

- Generative text: deterministic template NLG on-device; no external LLM call, no fabricated facts; labelled as draft for review.
- ML: the three models above; weights and metrics public (`app/model_weights.js`, `model/metrics.json`).
- Kindness Guard: rule-based and explainable (reason codes in the UI).
- Data: 100% synthetic; no PetFinder.my page scraped; no cookies, analytics or API keys.
- Development disclosure: prototype and Writeup were drafted with an AI coding assistant, then reviewed and tested by the entrant (per Kaggle staff guidance, Discussion #768803).

## 8. Limitations and next steps

Pilot with 3 shelters; retrain on real outcomes; A/B test micro-unit framing and match pools; native Malay/Korean review; gateway and beneficiary-ledger integration through PetFinder.my; accessibility audit. PawBridge will never invent facts, auto-publish a story, or call a forecast a promise.
