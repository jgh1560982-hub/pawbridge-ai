#!/usr/bin/env python3
"""
PawBridge AI — automated verification + screenshot capture (Playwright, headless Chromium).

What it does
  * serves this folder over a local HTTP server (no external network),
  * opens the app on desktop (1440x1000) and mobile (390x844),
  * drives every core flow with real clicks against the synthetic demo data:
      Studio note -> structure -> forecast -> suggestion apply -> story (EN/BM/KO),
      Donor page -> simulated donation (with sponsor match) -> Kindness Guard (spam + duplicate),
      PawDuty assistant (next actions, thank-you drafts, digest, ledger),
      Model & Trust (metrics, calibration, weights, cost calculator), KO/EN toggle,
      localStorage persistence, reset, sample-2 (Korean note) flow, file:// boot, mobile overflow.
  * saves deliverable screenshots into ../screens/,
  * fails (exit code 1) on any console error, page error, failed request or failed assertion.

Usage
    python3 tests/verify.py            # add --headed to watch, --no-shots to skip captures
"""
import argparse
import functools
import http.server
import os
import pathlib
import socketserver
import sys
import threading
from pathlib import Path

PWLIB = "/workspace/tmp/pwlibs/usr/lib/x86_64-linux-gnu"
if os.path.isdir(PWLIB):
    parts = [PWLIB, PWLIB + "/nss"]
    if os.environ.get("LD_LIBRARY_PATH"):
        parts.append(os.environ["LD_LIBRARY_PATH"])
    os.environ["LD_LIBRARY_PATH"] = ":".join(parts)

try:
    from playwright.sync_api import sync_playwright
except ImportError:  # pragma: no cover
    print("Playwright is required: pip install playwright && python3 -m playwright install chromium")
    sys.exit(2)

ROOT = Path(__file__).resolve().parent.parent
SHOTS = ROOT / "screens"
REPORT = Path(__file__).resolve().parent / "last_report.txt"

RESULTS = []


def check(name, cond, detail=""):
    ok = bool(cond)
    RESULTS.append((name, ok, str(detail)))
    line = ("PASS  " if ok else "FAIL  ") + name + (("  — " + str(detail)) if detail != "" else "")
    print(line)
    return ok


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, fmt, *args):
        pass

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()


def start_server():
    handler = functools.partial(QuietHandler, directory=str(ROOT))
    srv = socketserver.ThreadingTCPServer(("127.0.0.1", 0), handler)
    srv.daemon_threads = True
    port = srv.server_address[1]
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv, port


class Collector:
    def __init__(self, page, label):
        self.label = label
        self.console = []
        self.pageerrors = []
        self.failed = []
        page.on("console", lambda m: self.console.append(m.text) if m.type == "error" else None)
        page.on("pageerror", lambda e: self.pageerrors.append(str(e)))
        page.on("requestfailed", lambda r: self.failed.append(r.url + " :: " + str(r.failure)))


# --------------------------------------------------------------------------- helpers
def txt(pg, sel):
    return pg.inner_text(sel).strip()


def val(pg, sel):
    return pg.input_value(sel)


def pct(pg):
    return txt(pg, '[data-testid="success-pct"]')


def go(pg, view):
    pg.click('.tab[data-view="%s"]' % view)
    pg.wait_for_timeout(260)


def fresh(pg, url):
    pg.goto(url)
    pg.evaluate("() => { try { localStorage.clear(); } catch(e) {} }")
    pg.reload()
    pg.wait_for_timeout(380)


def has(pg, sel):
    return pg.locator(sel).count() > 0


# --------------------------------------------------------------------------- test sections
def test_boot(pg):
    print("\n== A. Boot & first screen ==")
    check("page title mentions PawBridge", "PawBridge" in pg.title(), pg.title())
    check("4 tabs rendered", pg.locator(".tab").count() == 4)
    check("build tab is active by default", "active" in pg.get_attribute('.tab[data-view="build"]', "class"))
    check("demo badge says 100% synthetic", "100% synthetic" in txt(pg, ".demo-badge"))

    note = val(pg, "#noteInput")
    check("sample note prefilled (Mochi / Shah Alam)", "Mochi" in note and "Shah Alam" in note)

    ex = txt(pg, "#extractPanel")
    for label, expected in [("Species", "Dog"), ("Animals", "1"), ("Name", "Mochi"),
                            ("Needs", "Vet check & treatment"), ("Urgency", "Urgent"),
                            ("Suggested goal", "RM 610"), ("Suggested days", "7 d")]:
        check("extract: %s = %s" % (label, expected), label in ex and expected in ex, ex.replace("\n", " ")[:120])
    check("extract lists matched phrases", "hit by a motorbike" in ex and "X-ray" in ex)

    check("form pet name = Mochi", val(pg, "#fPetName") == "Mochi")
    check("form species = dog", val(pg, "#fSpecies") == "dog")
    check("form need = vet", val(pg, "#fNeed") == "vet")
    check("form count = 1", val(pg, "#fCount") == "1")
    check("form goal = 610", val(pg, "#fGoal") == "610")
    check("form days = 7", val(pg, "#fDays") == "7")
    check("form urgency = 2", val(pg, "#fUrgency") == "2")
    check("form shelter = Sunshine Paws Rescue", val(pg, "#fShelter") == "Sunshine Paws Rescue")

    check("8 booster toggles rendered", pg.locator("#flagToggles input[data-flag]").count() == 8)
    checked = pg.evaluate("""() => Array.from(document.querySelectorAll('#flagToggles input[data-flag]')).filter(i => i.checked).map(i => i.dataset.flag).sort()""")
    check("checked boosters = micro_unit, photo_face, verified, has_story", checked == ["has_story", "micro_unit", "photo_face", "verified"], checked)

    check("forecast: 65% chance", pct(pg) == "65%", pct(pg))
    check("forecast: expected raised RM 416", txt(pg, '[data-testid="exp-raised"]') == "RM 416", txt(pg, '[data-testid="exp-raised"]'))
    check("forecast: per 100 shares RM 423", txt(pg, '[data-testid="per100"]') == "RM 423", txt(pg, '[data-testid="per100"]'))
    check("forecast: band = Promising", "Promising" in txt(pg, ".dial-num"))

    sug = pg.locator(".sug-btn").all_inner_texts()
    check("forecast: 4 suggestions", len(sug) == 4, len(sug))
    check("suggestion #1 = sponsor match (+17 pts)", "Sponsor match fund active (+17 pts)" in sug[0].replace("\n", " "), sug[0].replace("\n", " "))
    check("suggestion #4 = lower goal to RM 550", "Lower goal to RM 550" in " ".join(sug), " | ".join(sug).replace("\n", " "))
    check("forecast footnote cites AUC 0.789 / Brier 0.189", "AUC 0.789" in txt(pg, "#forecastPanel") and "Brier 0.189" in txt(pg, "#forecastPanel"))

    drv = pg.locator(".driver").all_inner_texts()
    check("forecast: 6 driver rows", len(drv) == 6, len(drv))
    check("driver #1 = goal amount -19 pts", "Goal amount (RM 610)" in drv[0] and "−19" in drv[0], drv[0].replace("\n", " "))

    check("story title generated (EN)", txt(pg, '[data-testid="story-title"]') == "Help Mochi get the vet care this puppy needs", txt(pg, '[data-testid="story-title"]'))
    check("story has 3 paragraphs", pg.locator('[data-testid="story-box"] p').count() == 3)
    story = txt(pg, '[data-testid="story-box"]')
    check("story mentions RM610, vet check, verified rescuer", "RM610" in story and "vet check" in story and "verified rescuer" in story)
    check("story caption has days-left and micro-unit", "RM610 needed · 5 days left · RM1 = one treat" in txt(pg, '[data-testid="story-caption"]'))
    check("story facts line present", "Mochi · Dog · Vet check & treatment" in txt(pg, "#storyPanel"))


def test_story_languages(pg):
    print("\n== B. Story languages & copy ==")
    pg.click('[data-story-lang="bm"]')
    pg.wait_for_timeout(160)
    check("BM story title", txt(pg, '[data-testid="story-title"]') == "Bantu Mochi dapatkan rawatan veterinar", txt(pg, '[data-testid="story-title"]'))
    check("BM caption generated", "RM610 diperlukan" in txt(pg, '[data-testid="story-caption"]'))
    pg.click('[data-story-lang="ko"]')
    pg.wait_for_timeout(160)
    check("KO story title", txt(pg, '[data-testid="story-title"]') == "Mochi의 병원 치료, 함께해주세요", txt(pg, '[data-testid="story-title"]'))
    check("KO caption generated", "목표 RM610" in txt(pg, '[data-testid="story-caption"]'))
    pg.click('[data-story-lang="en"]')
    pg.wait_for_timeout(160)
    check("back to EN story", txt(pg, '[data-testid="story-title"]') == "Help Mochi get the vet care this puppy needs")

    btn = pg.locator("[data-copy-story]")
    btn.click()
    pg.wait_for_timeout(220)
    check("copy story button confirms", "Copied ✓" in btn.inner_text(), btn.inner_text())
    check("copy story toast shown", "Copied ✓" in txt(pg, "#toast"), txt(pg, "#toast"))

    btn2 = pg.locator("[data-copy-story-caption]")
    btn2.click()
    pg.wait_for_timeout(200)
    check("copy caption button confirms", "Copied ✓" in btn2.inner_text())


def test_language_toggle(pg):
    print("\n== C. EN / 한국어 UI toggle ==")
    pg.click("#langToggle")
    pg.wait_for_timeout(300)
    check("html lang = ko", pg.evaluate("document.documentElement.lang") == "ko")
    check("KO tab label", txt(pg, '.tab[data-view="build"]') == "1 · 캠페인 스튜디오", txt(pg, '.tab[data-view="build"]'))
    check("KO forecast heading", "성공 예측" in txt(pg, "#forecastPanel h2"))
    check("KO analyze button", "메모 구조화하기" in txt(pg, "#analyzeBtn"))
    check("KO suggestion label", "스폰서 매칭 펀드 있음" in " ".join(pg.locator(".sug-btn").all_inner_texts()))
    check("forecast value unchanged in KO", pct(pg) == "65%")
    pg.click("#langToggle")
    pg.wait_for_timeout(300)
    check("html lang back to en", pg.evaluate("document.documentElement.lang") == "en")
    check("EN tab label restored", txt(pg, '.tab[data-view="build"]') == "1 · Campaign Studio")


def test_forecast_apply(pg):
    print("\n== D. Forecast suggestions -> apply ==")
    pg.click('.sug-btn[data-apply-key="match_fund"]')
    pg.wait_for_timeout(260)
    check("apply match fund -> 82%", pct(pg) == "82%", pct(pg))
    check("match_fund checkbox now checked", pg.is_checked('#flagToggles input[data-flag="match_fund"]'))
    check("apply toast shown", "Applied" in txt(pg, "#toast"), txt(pg, "#toast"))
    check("match suggestion disappears after apply", not has(pg, '.sug-btn[data-apply-key="match_fund"]'))
    check("exp. raised updates to RM 498", txt(pg, '[data-testid="exp-raised"]') == "RM 498", txt(pg, '[data-testid="exp-raised"]'))

    pg.click('.sug-btn[data-apply-key="share_plan"]')
    pg.wait_for_timeout(240)
    check("apply share plan -> 90%", pct(pg) == "90%", pct(pg))
    check("share_plan checkbox checked", pg.is_checked('#flagToggles input[data-flag="share_plan"]'))

    pg.click('.sug-btn[data-apply-key="evening_post"]')
    pg.wait_for_timeout(240)
    check("apply evening post -> 93%", pct(pg) == "93%", pct(pg))
    check("remaining suggestion is a goal cut", has(pg, '.sug-btn[data-apply-key="goal"]'))


def test_donor_page(pg):
    print("\n== E. Donor page, simulated donation & Kindness Guard ==")
    go(pg, "campaign")
    check("donor page title = Mochi story", txt(pg, '[data-testid="campaign-title"]') == "Help Mochi get the vet care this puppy needs")
    check("donor page badges: verified + urgent + 5 days left", "Verified rescuer" in txt(pg, ".badge-row") and "Urgent" in txt(pg, ".badge-row") and "5 days left" in txt(pg, ".badge-row"))
    check("raised RM 137 of RM 610", txt(pg, '[data-testid="campaign-raised"]') == "RM 137" and "RM 610" in txt(pg, ".cp-progress-row"))
    check("progress = 22%", pg.get_attribute(".progress", "aria-valuenow") == "22", pg.get_attribute(".progress", "aria-valuenow"))
    check("9 donors shown", "9 donors" in txt(pg, ".cp-progress-row"))
    check("match banner appears after sponsor match applied", has(pg, '[data-testid="match-banner"]') and "matched 2× up to RM 100" in txt(pg, '[data-testid="match-banner"]') and "PawBank Community Fund" in txt(pg, '[data-testid="match-banner"]'), txt(pg, '[data-testid="match-banner"]') if has(pg, '[data-testid="match-banner"]') else "")

    budget = pg.locator(".budget-table tr").all_inner_texts()
    check("budget: 3 line items + total row", len(budget) == 4, len(budget))
    check("budget line items RM 214 / 275 / 121", any("RM 214" in r for r in budget) and any("RM 275" in r for r in budget) and any("RM 121" in r for r in budget), budget)
    check("budget sums to RM 610", "RM 610" in budget[-1], budget[-1].replace("\n", " "))

    check("donor wall: 9 seeded gifts", pg.locator("#donorWall .wall-item").count() == 9)
    check("Kindness Guard: 9 verified · 0 held", txt(pg, "#guardStats") == "9 verified · 0 held for review", txt(pg, "#guardStats"))

    # preset selection & hint
    pg.click('#donatePresets .amt-btn[data-amount="10"]')
    pg.wait_for_timeout(120)
    check("preset RM 10 selected & donate button label", "Donate RM 10 (simulated)" in txt(pg, "#donateBtn") and "one day of medication" in txt(pg, "#donateAmountHint"), txt(pg, "#donateAmountHint"))

    # custom amount
    pg.fill("#customAmount", "12")
    pg.wait_for_timeout(120)
    check("custom amount RM 12 -> share-of-vet-bill meaning", "RM 12 — a share of the vet bill" in txt(pg, "#donateAmountHint"), txt(pg, "#donateAmountHint"))
    check("custom amount updates donate button", "Donate RM 12 (simulated)" in txt(pg, "#donateBtn"))

    # missing name -> inline toast
    pg.click('#donatePresets .amt-btn[data-amount="10"]')
    pg.wait_for_timeout(100)
    pg.fill("#donorName", "")
    pg.click("#donateBtn")
    pg.wait_for_timeout(160)
    check("empty name -> toast, modal stays hidden", "Please enter your name" in txt(pg, "#toast") and not pg.is_visible("#checkoutModal"), txt(pg, "#toast"))

    # normal gift with match + cancel first
    pg.fill("#donorName", "Nur Aina")
    pg.fill("#donorMsg", "Get well soon Mochi!")
    pg.click("#donateBtn")
    pg.wait_for_timeout(180)
    check("checkout modal opens", pg.is_visible("#checkoutModal"))
    summary = txt(pg, "#checkoutSummary").replace("\n", " ")
    check("checkout summary: gift RM 10, match +RM 10, total RM 20", "RM 10" in summary and "+ RM 10" in summary and "RM 20" in summary, summary)
    pg.click("#cancelDonate")
    pg.wait_for_timeout(150)
    check("cancel closes modal and changes nothing", (not pg.is_visible("#checkoutModal")) and txt(pg, '[data-testid="campaign-raised"]') == "RM 137")

    pg.click("#donateBtn")
    pg.wait_for_timeout(160)
    pg.click("#confirmDonate")
    pg.wait_for_timeout(320)
    check("after gift: raised RM 157 (incl. RM 10 match)", txt(pg, '[data-testid="campaign-raised"]') == "RM 157", txt(pg, '[data-testid="campaign-raised"]'))
    check("after gift: 10 verified · 0 held", txt(pg, "#guardStats") == "10 verified · 0 held for review", txt(pg, "#guardStats"))
    top = pg.locator("#donorWall .wall-item").first.inner_text().replace("\n", " ")
    check("wall top item = Nur Aina with +RM 10 matched", "Nur Aina" in top and "+RM 10 matched" in top and "Verified" in top, top)
    check("thank-you toast", "Thank you, Nur Aina" in txt(pg, "#toast"), txt(pg, "#toast"))
    check("match pool reduced to RM 90", "up to RM 90" in txt(pg, '[data-testid="match-banner"]'))
    check("donor message cleared after gift", pg.input_value("#donorMsg") == "")

    # spam test -> held
    pg.click("#spamTestBtn")
    pg.wait_for_timeout(140)
    check("spam test fills PromoBot + message + RM 5", val(pg, "#donorName") == "PromoBot" and "claim-now.example" in val(pg, "#donorMsg") and "Donate RM 5 (simulated)" in txt(pg, "#donateBtn"))
    pg.click("#donateBtn")
    pg.wait_for_timeout(160)
    pg.click("#confirmDonate")
    pg.wait_for_timeout(320)
    check("spam gift held: 10 verified · 1 held", txt(pg, "#guardStats") == "10 verified · 1 held for review", txt(pg, "#guardStats"))
    check("spam gift does not change total", txt(pg, '[data-testid="campaign-raised"]') == "RM 157")
    check("held toast", "held this gift for review" in txt(pg, "#toast"), txt(pg, "#toast"))
    held = pg.locator("#donorWall .wall-item.held")
    check("1 held wall item shown", held.count() == 1)
    held_txt = held.first.inner_text().replace("\n", " ")
    check("held item lists reasons (link, spam words)", "PromoBot" in held_txt and "contains a link" in held_txt and "spam words" in held_txt, held_txt)

    # duplicate message -> held
    pg.click('#donatePresets .amt-btn[data-amount="5"]')
    pg.fill("#donorName", "Nur Aina")
    pg.fill("#donorMsg", "Get well soon Mochi!")
    pg.click("#donateBtn")
    pg.wait_for_timeout(160)
    pg.click("#confirmDonate")
    pg.wait_for_timeout(320)
    check("duplicate gift held: 10 verified · 2 held", txt(pg, "#guardStats") == "10 verified · 2 held for review", txt(pg, "#guardStats"))
    check("duplicate does not change total", txt(pg, '[data-testid="campaign-raised"]') == "RM 157")
    dup = pg.locator("#donorWall .wall-item.held").first.inner_text().replace("\n", " ")
    check("duplicate reason shown", "duplicate message" in dup, dup)

    # copy share kit
    pg.click("#copyShareBtn")
    pg.wait_for_timeout(220)
    check("copy share caption from donor page", "Copied ✓" in txt(pg, "#toast"), txt(pg, "#toast"))

    # campaign switch: Luna (match fund + cat) & Kopi
    pg.click('#campaignSwitch .pill[data-campaign-id="luna"]')
    pg.wait_for_timeout(240)
    check("Luna campaign title", "Luna and 3 kittens get their first vaccines" in txt(pg, '[data-testid="campaign-title"]'), txt(pg, '[data-testid="campaign-title"]'))
    check("Luna raised RM 142, 8 donors", txt(pg, '[data-testid="campaign-raised"]') == "RM 142" and "8 donors" in txt(pg, ".cp-progress-row"))
    check("Luna match banner = The Purrfect Café up to RM 80", "The Purrfect Café" in txt(pg, '[data-testid="match-banner"]') and "up to RM 80" in txt(pg, '[data-testid="match-banner"]'))
    check("Luna preset meaning = the first vaccine dose", "the first vaccine dose" in txt(pg, "#donatePresets"))
    pg.click('#campaignSwitch .pill[data-campaign-id="kopi"]')
    pg.wait_for_timeout(240)
    check("Kopi raised RM 276, 15 donors, 2 days left", txt(pg, '[data-testid="campaign-raised"]') == "RM 276" and "15 donors" in txt(pg, ".cp-progress-row") and "2 days left" in txt(pg, ".badge-row"))
    check("Kopi has no match banner", not has(pg, '[data-testid="match-banner"]'))
    pg.click('#campaignSwitch .pill[data-campaign-id="draft"]')
    pg.wait_for_timeout(200)


def test_assistant(pg):
    print("\n== F. PawDuty assistant ==")
    go(pg, "assistant")
    check("stat: 3 active campaigns", txt(pg, '[data-testid="stat-active"]') == "3")
    check("stat: total raised RM 575", txt(pg, '[data-testid="stat-raised"]') == "RM 575", txt(pg, '[data-testid="stat-raised"]'))
    check("stat: 33 verified donors", txt(pg, '[data-testid="stat-donors"]') == "33", txt(pg, '[data-testid="stat-donors"]'))
    odds = txt(pg, '[data-testid="stat-odds"]')
    check("stat: avg odds is a percent", odds.endswith("%") and 0 < int(odds[:-1]) < 100, odds)

    titles = [t_.replace("\n", " ") for t_ in pg.locator("#nextActions .action-title").all_inner_texts()]
    check("3 next actions", len(titles) == 3, len(titles))
    check("action: review 2 held gifts", any("Review 2 held gift(s)" in t_ for t_ in titles), titles)
    check("action: final stretch for Kopi", any("Final stretch for Kopi: 92% funded, 2 days left" in t_ for t_ in titles), titles)
    check("action: apply a forecast fix to Mochi", any("Apply one forecast fix to Mochi" in t_ for t_ in titles), titles)

    cards = pg.locator("#thankYouPanel .thanks-card")
    check("4 thank-you drafts", cards.count() == 4, cards.count())
    first = cards.first.inner_text().replace("\n", " ")
    check("latest draft = Nur Aina, RM10, Mochi", "Nur Aina" in first and "RM10" in first and "Mochi" in first, first[:130])
    check("draft body mentions meaning + shelter", "one day of medication" in first and "Sunshine Paws Rescue" in first)
    check("latest draft highlighted as fresh", "fresh" in pg.get_attribute("#thankYouPanel .thanks-card", "class"))
    cbtn = pg.locator("#thankYouPanel [data-copy-thanks]").first
    cbtn.click()
    pg.wait_for_timeout(200)
    check("copy thank-you draft", "Copied ✓" in cbtn.inner_text(), cbtn.inner_text())

    digest = txt(pg, "#digestBox")
    check("digest: weekly impact with RM 575 & 33 donors", "PawBridge weekly impact" in digest and "RM575 raised in total · 33 donors" in digest, digest[:160].replace("\n", " | "))
    check("digest: 2 held gifts line", "2 gift(s) held by Kindness Guard" in digest)

    rows = pg.locator("#ledgerPanel tbody tr")
    check("ledger shows 12 recent rows", rows.count() == 12, rows.count())
    check("ledger has 7 columns", pg.locator("#ledgerPanel thead th").count() == 7)
    r0 = rows.nth(0).inner_text().replace("\n", " ").replace("\t", " ")
    r2 = rows.nth(2).inner_text().replace("\n", " ").replace("\t", " ")
    check("ledger row 1 = Nur Aina (held duplicate)", "Nur Aina" in r0 and "Held" in r0 and "duplicate message" in r0, r0)
    check("ledger row 3 = Nur Aina (verified, +RM 10 match)", "Nur Aina" in r2 and "Verified" in r2 and "+RM 10" in r2, r2)
    ledger_txt = txt(pg, "#ledgerPanel")
    check("ledger contains PromoBot held row", "PromoBot" in ledger_txt and "contains a link, spam words" in ledger_txt)

    # CTA navigates to the campaign page
    ctas = pg.locator("#nextActions .action-cta")
    check("next actions have CTA buttons", ctas.count() >= 2, ctas.count())


def test_model(pg):
    print("\n== G. Model & Trust ==")
    go(pg, "model")
    mm = txt(pg, "#modelMetrics").replace("\n", " | ")
    for expect in ["0.789", "0.693", "71.3%", "0.189", "0.248", "0.349", "RM 92", "RM 121", "0.393", "RM 70", "4,800 / 1,200"]:
        check("metric present: %s" % expect, expect in mm)
    check("12 metric cards", pg.locator("#modelMetrics .metric").count() == 12)
    check("calibration table: 10 decile rows", pg.locator("#calibrationTable tbody tr").count() == 10)
    cal0 = pg.locator("#calibrationTable tbody tr").first.inner_text().replace("\n", " ")
    check("calibration row 1: 10.0% -> 5.8% (n 120)", "10.0%" in cal0 and "5.8%" in cal0 and "120" in cal0, cal0)
    check("weights: 12 coefficient rows", pg.locator("#weightsList .wrow").count() == 12)
    w_first = pg.locator("#weightsList .wrow").first.inner_text().replace("\n", " ")
    w_last = pg.locator("#weightsList .wrow").last.inner_text().replace("\n", " ")
    check("top weight = match_fund +0.89", "match_fund" in w_first and "+0.89" in w_first, w_first)
    check("bottom weight = log_goal -0.90", "log_goal" in w_last and "0.90" in w_last, w_last)
    check("6 AI-disclosure items", pg.locator("#disclosureList li").count() == 6)
    check("disclosure mentions AI coding assistant", "AI coding assistant" in txt(pg, "#disclosureList"))
    check("3 simulated-vs-real items", pg.locator("#simList li").count() == 3)
    check("fund flow has 5 steps", pg.locator("#fundFlow .flow-step").count() == 5)
    check("fund flow includes PetFinder.my payment gateway", "PetFinder.my payment gateway" in txt(pg, "#fundFlow"))

    check("cost default: funds RM 2,983", txt(pg, '[data-testid="cost-funds"]') == "RM 2,983", txt(pg, '[data-testid="cost-funds"]'))
    check("cost default: total RM 14.00", txt(pg, '[data-testid="cost-total"]') == "RM 14.00", txt(pg, '[data-testid="cost-total"]'))
    check("cost default: RM 0.47 per RM 100", txt(pg, '[data-testid="cost-per100"]') == "RM 0.47", txt(pg, '[data-testid="cost-per100"]'))
    check("cost default: 0.47% of funds", txt(pg, '[data-testid="cost-ratio"]') == "0.47%", txt(pg, '[data-testid="cost-ratio"]'))
    check("cost breakdown: inference RM 0.00", "Model inference (browser)" in txt(pg, ".cost-breakdown") and "RM 0.00" in txt(pg, ".cost-breakdown"))

    pg.check("#cLlm")
    pg.wait_for_timeout(160)
    check("LLM polish on -> cost RM 21.00", txt(pg, '[data-testid="cost-total"]') == "RM 21.00", txt(pg, '[data-testid="cost-total"]'))
    check("LLM polish on -> ratio 0.70%", txt(pg, '[data-testid="cost-ratio"]') == "0.70%", txt(pg, '[data-testid="cost-ratio"]'))

    pg.uncheck("#cLlm")
    pg.fill("#cActive", "2000")
    pg.wait_for_timeout(200)
    check("2,000 users -> funds RM 5,966", txt(pg, '[data-testid="cost-funds"]') == "RM 5,966", txt(pg, '[data-testid="cost-funds"]'))
    check("2,000 users -> cost stays RM 14.00", txt(pg, '[data-testid="cost-total"]') == "RM 14.00", txt(pg, '[data-testid="cost-total"]'))
    check("2,000 users -> ratio 0.23%", txt(pg, '[data-testid="cost-ratio"]') == "0.23%", txt(pg, '[data-testid="cost-ratio"]'))
    pg.fill("#cActive", "1000")
    pg.wait_for_timeout(150)


def test_persistence_and_reset(pg):
    print("\n== H. Persistence, reset & Korean-note flow ==")
    pg.reload()
    pg.wait_for_timeout(450)
    check("view persists after reload (model tab active)", "active" in pg.get_attribute('.tab[data-view="model"]', "class"))
    go(pg, "campaign")
    check("gifts persist after reload (10 verified · 2 held)", txt(pg, "#guardStats") == "10 verified · 2 held for review", txt(pg, "#guardStats"))
    check("raised RM 157 persists after reload", txt(pg, '[data-testid="campaign-raised"]') == "RM 157")
    go(pg, "build")
    check("forecast 93% persists after reload", pct(pg) == "93%", pct(pg))

    # reset (two-step, no browser confirm dialog)
    pg.click("#resetDemo")
    pg.wait_for_timeout(140)
    check("reset arms on first click", "Click again to reset" in txt(pg, "#resetDemo"), txt(pg, "#resetDemo"))
    pg.click("#resetDemo")
    pg.wait_for_timeout(360)
    check("reset toast", "Demo reset to the starting sample." in txt(pg, "#toast"), txt(pg, "#toast"))
    check("reset returns to build view & 65%", "active" in pg.get_attribute('.tab[data-view="build"]', "class") and pct(pg) == "65%", pct(pg))
    check("reset un-checks match_fund", not pg.is_checked('#flagToggles input[data-flag="match_fund"]'))
    go(pg, "campaign")
    check("reset restores 9 verified · 0 held & RM 137", txt(pg, "#guardStats") == "9 verified · 0 held for review" and txt(pg, '[data-testid="campaign-raised"]') == "RM 137")

    # sample 2: Korean note with 3 kittens
    go(pg, "build")
    pg.click('.sample-chip[data-sample="1"]')
    pg.wait_for_timeout(300)
    check("sample 2: pet name 루나", val(pg, "#fPetName") == "루나", val(pg, "#fPetName"))
    check("sample 2: species cat, need vaccination, count 3", val(pg, "#fSpecies") == "cat" and val(pg, "#fNeed") == "vaccination" and val(pg, "#fCount") == "3")
    check("sample 2: goal RM 500, days 14, urgency 1", val(pg, "#fGoal") == "500" and val(pg, "#fDays") == "14" and val(pg, "#fUrgency") == "1")
    check("sample 2: has_story unchecked until generated", not pg.is_checked('#flagToggles input[data-flag="has_story"]'))
    check("sample 2: story panel shows empty hint", "Generate story & share kit" in txt(pg, "#storyPanel"))
    check("sample 2: story suggestion offered", has(pg, '.sug-btn[data-apply-key="has_story"]'))
    check("sample 2: extract shows Cat / 3 / 예방접종", "Cat" in txt(pg, "#extractPanel") and "Vaccination & deworming" in txt(pg, "#extractPanel"))
    before = int(pct(pg).rstrip("%"))
    pg.click("#generateBtn")
    pg.wait_for_timeout(300)
    check("sample 2: generate -> EN story title", txt(pg, '[data-testid="story-title"]') == "Help 루나 and 3 kittens get their first vaccines", txt(pg, '[data-testid="story-title"]'))
    after = int(pct(pg).rstrip("%"))
    check("sample 2: generate adds the story boost (%d%% -> %d%%)" % (before, after), after > before, (before, after))
    pg.click('[data-story-lang="ko"]')
    pg.wait_for_timeout(160)
    check("sample 2: KO story title", txt(pg, '[data-testid="story-title"]') == "루나와 아기 고양이 3마리의 첫 예방접종을 도와주세요", txt(pg, '[data-testid="story-title"]'))
    go(pg, "campaign")
    check("sample 2: draft pill renamed to 루나", "루나" in txt(pg, "#campaignSwitch .pill.active"), txt(pg, "#campaignSwitch .pill.active"))
    check("sample 2: donor page title for 루나", "루나 and 3 kittens" in txt(pg, '[data-testid="campaign-title"]'), txt(pg, '[data-testid="campaign-title"]'))
    check("sample 2: new pet identity resets the draft ledger", txt(pg, '[data-testid="campaign-raised"]') == "RM 0" and "0 donors" in txt(pg, ".cp-progress-row"), txt(pg, ".cp-progress-row"))


def test_mobile(browser, url, errors):
    print("\n== I. Mobile viewport (390 x 844) ==")
    ctx = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2)
    pg = ctx.new_page()
    col = Collector(pg, "mobile")
    errors.append(col)
    fresh(pg, url)
    check("mobile: forecast renders 65%", pct(pg) == "65%", pct(pg))
    for view in ["build", "campaign", "assistant", "model"]:
        go(pg, view)
        sw, cw = pg.evaluate("() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]")
        check("mobile %s: no horizontal overflow (%d <= %d)" % (view, sw, cw), sw <= cw + 1)
    go(pg, "campaign")
    check("mobile: campaign title visible", "Help Mochi" in txt(pg, '[data-testid="campaign-title"]'))
    check("mobile: donate button visible", pg.is_visible("#donateBtn"))
    ctx.close()


def test_file_url(browser, errors):
    print("\n== J. file:// boot (offline) ==")
    ctx = browser.new_context(viewport={"width": 1440, "height": 1000})
    pg = ctx.new_page()
    col = Collector(pg, "file")
    errors.append(col)
    pg.goto("file://" + str((ROOT / "index.html").resolve()))
    pg.wait_for_timeout(550)
    check("file://: forecast renders 65%", pct(pg) == "65%", pct(pg))
    check("file://: story title rendered", txt(pg, '[data-testid="story-title"]') == "Help Mochi get the vet care this puppy needs")
    ctx.close()


def capture_screens(browser, url, errors):
    print("\n== Screenshots ==")
    SHOTS.mkdir(parents=True, exist_ok=True)
    ctx = browser.new_context(viewport={"width": 1440, "height": 1000}, device_scale_factor=1)
    pg = ctx.new_page()
    col = Collector(pg, "shots-desktop")
    errors.append(col)
    fresh(pg, url)
    pg.screenshot(path=str(SHOTS / "01_studio_forecast_desktop.png"), full_page=True)

    # richer donor page: apply sponsor match, make a matched gift, then a held spam gift
    pg.click('.sug-btn[data-apply-key="match_fund"]')
    pg.wait_for_timeout(220)
    go(pg, "campaign")
    pg.click('#donatePresets .amt-btn[data-amount="10"]')
    pg.fill("#donorName", "Nur Aina")
    pg.fill("#donorMsg", "Get well soon Mochi!")
    pg.click("#donateBtn")
    pg.wait_for_timeout(180)
    pg.click("#confirmDonate")
    pg.wait_for_timeout(320)
    pg.click("#spamTestBtn")
    pg.click("#donateBtn")
    pg.wait_for_timeout(180)
    pg.click("#confirmDonate")
    pg.wait_for_timeout(320)
    pg.screenshot(path=str(SHOTS / "02_donor_page_desktop.png"), full_page=True)

    pg.wait_for_timeout(3300)  # let the toast fade before the assistant shot
    go(pg, "assistant")
    pg.wait_for_timeout(250)
    pg.screenshot(path=str(SHOTS / "03_pawduty_assistant_desktop.png"), full_page=True)

    go(pg, "model")
    pg.wait_for_timeout(250)
    pg.screenshot(path=str(SHOTS / "04_model_trust_desktop.png"), full_page=True)

    # Korean UI snapshot
    pg.click("#langToggle")
    pg.wait_for_timeout(300)
    go(pg, "build")
    pg.wait_for_timeout(250)
    pg.screenshot(path=str(SHOTS / "05_studio_korean_desktop.png"), full_page=True)
    ctx.close()

    ctx = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2)
    pg = ctx.new_page()
    col = Collector(pg, "shots-mobile")
    errors.append(col)
    fresh(pg, url)
    pg.screenshot(path=str(SHOTS / "06_studio_mobile.png"), full_page=True)
    go(pg, "campaign")
    pg.screenshot(path=str(SHOTS / "07_donor_page_mobile.png"), full_page=True)
    ctx.close()
    for f in sorted(SHOTS.glob("*.png")):
        check("screenshot saved: %s" % f.name, f.stat().st_size > 20000, "%d bytes" % f.stat().st_size)


# --------------------------------------------------------------------------- main
def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--headed", action="store_true")
    ap.add_argument("--no-shots", action="store_true")
    args = ap.parse_args()

    srv, port = start_server()
    url = "http://127.0.0.1:%d/index.html" % port
    errors = []

    with sync_playwright() as pw:
        browser = pw.chromium.launch(headless=not args.headed)
        ctx = browser.new_context(viewport={"width": 1440, "height": 1000})
        pg = ctx.new_page()
        col = Collector(pg, "desktop")
        errors.append(col)

        fresh(pg, url)
        test_boot(pg)
        test_story_languages(pg)
        test_language_toggle(pg)
        test_forecast_apply(pg)
        test_donor_page(pg)
        test_assistant(pg)
        test_model(pg)
        test_persistence_and_reset(pg)

        if not args.no_shots:
            capture_screens(browser, url, errors)

        test_mobile(browser, url, errors)
        test_file_url(browser, errors)
        browser.close()
    srv.shutdown()

    console_errors = []
    page_errors = []
    failed_requests = []
    for c in errors:
        console_errors.extend("[%s] %s" % (c.label, m) for m in c.console)
        page_errors.extend("[%s] %s" % (c.label, m) for m in c.pageerrors)
        failed_requests.extend("[%s] %s" % (c.label, m) for m in c.failed)

    print("\n== Runtime health ==")
    check("console errors == 0", len(console_errors) == 0, "; ".join(console_errors[:5]))
    check("page errors == 0", len(page_errors) == 0, "; ".join(page_errors[:5]))
    check("failed network requests == 0", len(failed_requests) == 0, "; ".join(failed_requests[:5]))

    passed = sum(1 for _, ok, _ in RESULTS if ok)
    total = len(RESULTS)
    print("\n%d / %d checks passed" % (passed, total))

    lines = []
    lines.append("PawBridge AI — automated verification report")
    lines.append("target: %s" % url)
    lines.append("viewport: desktop 1440x1000 + mobile 390x844 + file:// boot")
    lines.append("result: %d / %d PASS" % (passed, total))
    lines.append("console errors: %d | page errors: %d | failed requests: %d" % (len(console_errors), len(page_errors), len(failed_requests)))
    lines.append("")
    for name, ok, detail in RESULTS:
        lines.append(("PASS  " if ok else "FAIL  ") + name + (("  — " + detail) if detail else ""))
    REPORT.write_text("\n".join(lines) + "\n", encoding="utf-8")
    print("report written to", REPORT)
    sys.exit(0 if passed == total else 1)


if __name__ == "__main__":
    main()
