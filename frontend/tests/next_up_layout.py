"""Read-only Next up layout matrix using intercepted API fixtures."""
from pathlib import Path
import os
import signal
import subprocess
import time
import socket
import browser_smoke as fixture
from playwright.sync_api import sync_playwright, expect

BASE = 'http://127.0.0.1:4185'
fixture.BASE = BASE
out = Path(__file__).resolve().parents[2] / 'artifacts/next-up-full-advice'
out.mkdir(parents=True, exist_ok=True)
gaps = [
    {"code": "SEVEN_DAY_WEIGHT_CHANGE_UNAVAILABLE", "message": "Seven-day weight change is unavailable because an exact comparison date is missing."},
    {"code": "AVERAGE_SLEEP_UNAVAILABLE", "message": "Average sleep is unavailable for the current seven-day recovery window."},
    {"code": "UNKNOWN", "message": "An unfamiliar recorded gap with enough text to span more than two lines on a phone. Keep the original text available without inventing a route."},
]
server = subprocess.Popen(['npm', 'run', 'preview', '--', '--host', '127.0.0.1', '--port', '4185', '--strictPort'],
                          cwd=Path(__file__).resolve().parents[1], stdout=subprocess.DEVNULL, start_new_session=True)
try:
    for _ in range(40):
        try:
            socket.create_connection(('127.0.0.1', 4185), timeout=1).close()
            break
        except OSError:
            time.sleep(.25)
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True, executable_path='/usr/bin/chromium')
        for width in [360, 1440]:
            for theme in ['light', 'dark']:
                for count in [0, 1, 3]:
                    for advice in [False, True]:
                        context = browser.new_context(viewport={'width': width, 'height': 1000}, color_scheme=theme, reduced_motion='reduce')
                        mock = fixture.MockApi()
                        fixture.install_mock(context, mock)
                        context.route('**/api/ai-analysis/weekly/latest', lambda route: route.fulfill(json=dict(
                            fixture.ANALYSIS, generatedAt='2026-12-09T00:00:00Z', dataGaps=gaps[:count],
                            freshness={'previousWeek': True, 'updatedSinceGenerated': True},
                            recommendations=[f'**{i + 1}. Keep the next session steady.** Prioritize a full night of sleep before increasing load. This long recommendation stays readable in full. Tail of recommendation {i + 1}.' for i in range(5)] if advice else [])))
                        page = context.new_page()
                        page.goto(BASE, wait_until='networkidle')
                        card = page.locator('.next-up')
                        expect(card.locator('.next-up-action')).to_have_count(count)
                        expect(card.get_by_role('link', name='Start workout')).to_have_count(0)
                        expect(card.locator('.button-primary')).to_have_count(0)
                        expect(card.get_by_role('button', name='Regenerate')).to_be_visible()
                        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
                        if advice:
                            expect(card.locator('.next-up-recommendations > li')).to_have_count(5)
                            expect(card.locator('.next-up-advice-copy strong')).to_have_count(5)
                            assert '**' not in card.locator('.next-up-recommendations').inner_text()
                            for copy in card.locator('.next-up-advice-copy').all():
                                assert copy.evaluate("el => getComputedStyle(el).maxHeight === 'none' && el.scrollHeight <= el.clientHeight + 1")
                            expect(card.get_by_text('Tail of recommendation 5.', exact=False)).to_be_visible()
                        if not advice:
                            expect(card.get_by_text('No recommendations in this analysis.')).to_be_visible()
                        # Enter the card by tabbing from its first control, then check every control reachable in DOM order.
                        info = card.get_by_role('button', name='About recorded gaps')
                        info.focus()
                        page.keyboard.press('Tab')
                        if count:
                            expect(card.locator('.next-up-action .next-up-copy').first).to_be_focused()
                            page.keyboard.press('Tab')
                            expect(card.get_by_role('link', name='Log weight')).to_be_focused()
                        page.keyboard.press('Escape')
                        page.screenshot(path=str(out / f'{width}-{theme}-{count}-gaps-{advice}-advice.png'), full_page=True)
                        card.screenshot(path=str(out / f'card-{width}-{theme}-{count}-{advice}.png'))
                        targets = [(link.inner_text(), link.get_attribute('href')) for link in card.get_by_role('link').all()]
                        for label, href in targets:
                            link = card.get_by_role('link', name=label, exact=True)
                            link.evaluate("element => element.scrollIntoView({block: 'center'})")
                            link.click()
                            expect(page).to_have_url(BASE + href)
                            page.goto(BASE, wait_until='networkidle')
                        context.close()
        browser.close()
    print('24 cases passed: 360/1440, light/dark, 0/1/3 gaps, 0/5 complete Markdown recommendations; outlined actions, keyboard focus, routes, no overflow.')
finally:
    os.killpg(server.pid, signal.SIGTERM)
