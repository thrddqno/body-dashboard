"""Read-only live Settings/MCP checks and screenshots."""
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

BASE = 'http://localhost:5173'
OUT = Path(__file__).resolve().parents[2] / 'artifacts/settings-connectors'
OUT.mkdir(parents=True, exist_ok=True)
with sync_playwright() as p:
    browser = p.chromium.launch(headless=True, executable_path='/usr/bin/chromium')
    for width in (1440, 360):
        for theme in ('light', 'dark'):
            context = browser.new_context(viewport={'width': width, 'height': 1050}, color_scheme=theme, reduced_motion='reduce')
            page = context.new_page()
            errors = []
            page.on('pageerror', lambda error: errors.append(str(error)))
            page.goto(BASE + '/settings/ai', wait_until='networkidle')
            expect(page.get_by_role('heading', name='Settings', exact=True)).to_be_visible()
            expect(page.get_by_role('radio', name='API connector', exact=False)).to_be_checked()
            expect(page.get_by_label('API key', exact=True)).to_have_value('')
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), 'AI settings overflow'
            page.screenshot(path=str(OUT / f'ai-{width}-{theme}.png'), full_page=True)
            page.get_by_role('radio', name='Codex', exact=False).click()
            expect(page.get_by_text('Signed in', exact=True)).to_be_visible()
            expect(page.get_by_label('Model override')).to_have_value('')
            page.screenshot(path=str(OUT / f'codex-{width}-{theme}.png'), full_page=True)
            page.get_by_role('link', name='MCP', exact=True).click()
            expect(page.get_by_text('Available', exact=True)).to_be_visible(timeout=15000)
            assert page.locator('.mcp-tools li').count() >= 12
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), 'MCP settings overflow'
            page.screenshot(path=str(OUT / f'mcp-{width}-{theme}.png'), full_page=True)
            page.goto(BASE + '/integrations/mcp', wait_until='networkidle')
            expect(page).to_have_url(BASE + '/settings/mcp')
            assert not errors, errors
            context.close()
    browser.close()
print('Settings and MCP passed at 1440/360, light/dark; 12+ tools discovered; legacy redirect verified.')
