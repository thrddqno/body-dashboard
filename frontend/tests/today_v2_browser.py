from pathlib import Path
import sys,json,subprocess,time,socket
server=subprocess.Popen(['npm','run','preview','--','--host','127.0.0.1','--port','4180'],cwd=str(Path(__file__).resolve().parents[1]),stdout=subprocess.DEVNULL)
for attempt in range(40):
 try:
  socket.create_connection(('127.0.0.1',4180),timeout=1).close();break
 except OSError: time.sleep(0.25)
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))
import browser_smoke as fixture
fixture.BASE='http://127.0.0.1:4180'
from playwright.sync_api import sync_playwright,expect
out=Path(__file__).resolve().parents[2] / 'artifacts/today-v2';out.mkdir(parents=True,exist_ok=True)
with sync_playwright() as p:
 b=p.chromium.launch(headless=True,executable_path='/usr/bin/chromium')
 for width in [360,390,1440]:
  for theme in ['light','dark']:
   for state in ['populated','none','error','stale']:
    c=b.new_context(viewport={'width':width,'height':1000},color_scheme=theme)
    mock=fixture.MockApi();fixture.install_mock(c,mock)
    def analysis(route):
     if state=='error': route.fulfill(status=503,json={'message':'Temporary failure'})
     elif state=='none': route.fulfill(status=404,json={'message':'No analysis'})
     else: route.fulfill(json=dict(fixture.ANALYSIS,generatedAt='2026-11-30T00:00:00Z' if state=='stale' else fixture.STAMP,dataGaps=['No body weight metrics are available.']))
    c.route('**/api/ai-analysis/weekly/latest',analysis)
    page=c.new_page();page.goto('http://127.0.0.1:4180');page.wait_for_load_state('networkidle')
    card=page.locator('.next-up');expect(card.get_by_role('heading',name='Next up')).to_be_visible()
    if state=='none': expect(card.get_by_role('button',name='Generate weekly analysis')).to_be_visible()
    elif state=='error': expect(card.get_by_role('button',name='Retry')).to_be_visible()
    else:
     link=card.get_by_role('link',name='Add measurement');expect(link).to_have_attribute('href','/measurements');link.focus();expect(link).to_be_focused()
     if state=='stale': expect(card.get_by_text('From a previous week',exact=True)).to_be_visible();expect(card.get_by_role('button',name='Regenerate')).to_be_visible()
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    if state=='populated':
     for link in card.get_by_role('link').all():
      target=link.get_attribute('href')
      link.click();expect(page).to_have_url('http://127.0.0.1:4180'+target)
      page.goto('http://127.0.0.1:4180');page.wait_for_load_state('networkidle')
    page.screenshot(path=str(out/f'{width}-{theme}-{state}.png'),full_page=True)
    if width==1440 and theme=='light' and state=='populated':
     with page.expect_download() as dl: page.get_by_role('button',name="Download today's session guide (PDF)").click()
     dl.value.save_as(str(out/'guide.pdf'))
    c.close()
 c=b.new_context(viewport={'width':1440,'height':1000})
 mock=fixture.MockApi();fixture.install_mock(c,mock)
 names=['Machine Chest Press','Chest-supported row machine','Incline Dumbbell Press (Machine)','Neutral-Grip Pulldown','Seated Machine Shoulder Press','Reverse Pec Deck','Rope Pressdown','Cable Curl']
 def stress(route):
  route.fulfill(json={'date':fixture.TODAY,'workoutType':'UPPER_B','title':'Upper B','subtitle':'Eight exercise guide','type':'workout','dayOfWeek':'THURSDAY','warmup':[],'guardrails':[],'optional':[],'exercises':[{'name':name,'setPrescription':'2-3 sets'} for name in names]})
 c.route('**/api/training-plans/**',stress)
 page=c.new_page();page.goto('http://127.0.0.1:4180');page.wait_for_load_state('networkidle')
 with page.expect_download() as dl: page.get_by_role('button',name="Download today's session guide (PDF)").click()
 dl.value.save_as(str(out/'guide-eight-exercises.pdf'))
 c.close()
 b.close()
print('24 viewport/theme/state checks passed; PDF downloaded')

server.terminate()
