from playwright.sync_api import sync_playwright
from pathlib import Path
import json, hashlib, threading, functools, argparse, os, tempfile
parser=argparse.ArgumentParser();parser.add_argument("--site",required=True);parser.add_argument("--browser",default=os.environ.get("DREAM_CHROMIUM_PATH"));parser.add_argument("--screenshots");args=parser.parse_args()
ROOT=Path(args.site).resolve();shots=Path(args.screenshots).resolve() if args.screenshots else Path(tempfile.mkdtemp());shots.mkdir(parents=True,exist_ok=True)
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
server=ThreadingHTTPServer(("127.0.0.1",0),functools.partial(SimpleHTTPRequestHandler,directory=str(ROOT)))
threading.Thread(target=server.serve_forever,daemon=True).start()
BASE=f"http://127.0.0.1:{server.server_port}"
CHROME=args.browser
with sync_playwright() as p:
 browser=p.chromium.launch(executable_path=CHROME,args=['--enable-unsafe-swiftshader','--no-sandbox'])
 page=browser.new_page(viewport={'width':1366,'height':880},accept_downloads=True)
 errs=[]; page.on('pageerror',lambda e:errs.append(str(e)))
 page.goto(BASE+'/gallery/')
 page.locator('.card').first.wait_for()
 assert page.locator('.card').count()==len(json.load(open(ROOT/'index.json'))['items'])
 page.screenshot(path=str(shots/'gallery-home.png'),full_page=True)
 page.get_by_role('searchbox').fill('dot-record-cabinet')
 assert page.locator('.card').count()==1
 page.locator('.card').click()
 page.locator('.stage.ready').wait_for(timeout=60000)
 page.screenshot(path=str(shots/'gallery-furniture.png'),full_page=True)
 page.get_by_role('button',name='夜航').click()
 assert page.get_by_role('button',name='夜航').get_attribute('aria-pressed')=='true'
 page.get_by_role('button',name='俯视',exact=True).click()
 with page.expect_download() as d:page.get_by_role('button',name='下载家具 JSON').click()
 assert hashlib.sha256(Path(d.value.path()).read_bytes()).hexdigest()==next(x for x in json.load(open(ROOT/'index.json'))['items'] if x['id']=='dot-record-cabinet')['sha256']
 page.locator('#nav-houses').click()
 page.locator('.card').first.wait_for()
 assert page.locator('.card').count()==len(json.load(open(ROOT/'houses/index.json'))['items'])
 page.screenshot(path=str(shots/'gallery-houses.png'),full_page=True)
 page.get_by_role('searchbox').fill('cloud-tea')
 page.locator('.card').click()
 page.locator('.stage.ready').wait_for(timeout=90000)
 page.screenshot(path=str(shots/'gallery-tea.png'),full_page=True)
 page.get_by_role('button',name='栖露',exact=False).first.click()
 page.locator('#component[open]').wait_for()
 page.get_by_text('独立 3D 预览',exact=True).wait_for(timeout=60000)
 with page.expect_download() as d:page.get_by_role('button',name='单独下载家具 JSON').click()
 meta=json.load(open(ROOT/'houses/cloud-tea/v1/meta.json'));match=next(i for i in meta['dependencies'] if i['name']=='栖露')
 assert hashlib.sha256(Path(d.value.path()).read_bytes()).hexdigest()==match['sha256']
 page.screenshot(path=str(shots/'gallery-component.png'))
 page.get_by_role('button',name='×',exact=True).click()
 page.get_by_role('button',name='浮雕石框壁炉',exact=False).first.click()
 page.get_by_text('独立 3D 预览',exact=True).wait_for(timeout=60000)
 with page.expect_download() as d:page.get_by_role('button',name='下载内置渲染模型').click()
 assert json.load(open(d.value.path()))['id']==4
 page.get_by_role('button',name='×',exact=True).click()
 with page.expect_download() as d:page.get_by_role('button',name='下载完整住宅 JSON').click()
 assert hashlib.sha256(Path(d.value.path()).read_bytes()).hexdigest()==meta['files']['house.json']
 page.goto(BASE+'/gallery/#houses/moon')
 page.locator('.stage.ready').wait_for(timeout=90000)
 page.get_by_role('button',name='2F',exact=True).click()
 page.get_by_role('button',name='卧室',exact=True).click()
 page.screenshot(path=str(shots/'gallery-moon.png'),full_page=True)
 assert page.get_by_role('button',name='卧室',exact=True).get_attribute('aria-pressed')=='true'
 page.get_by_role('button',name='1F',exact=True).click()
 page.get_by_role('button',name='茶室',exact=True).click()
 assert page.get_by_role('button',name='茶室',exact=True).get_attribute('aria-pressed')=='true'
 page.get_by_role('button',name='整栋外观').click()
 assert page.get_by_role('button',name='整栋外观').get_attribute('aria-pressed')=='true'
 assert not errs, errs; print('DESKTOP PASS; errors',errs)
 page2=browser.new_page(viewport={'width':390,'height':844},is_mobile=True,has_touch=True,device_scale_factor=1)
 page2.goto(BASE+'/gallery/#houses/moon')
 page2.locator('.stage.ready').wait_for(timeout=90000)
 page2.get_by_role('button',name='1F',exact=True).click()
 page2.screenshot(path=str(shots/'gallery-mobile.png'),full_page=True)
 assert page2.evaluate('document.documentElement.scrollWidth<=innerWidth')
 print('MOBILE PASS')
 browser.close()
