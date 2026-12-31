"""Browser acceptance for stable furniture facets and native component catalog."""
from pathlib import Path
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
import argparse, functools, json, threading
from playwright.sync_api import sync_playwright

parser=argparse.ArgumentParser()
parser.add_argument("--site",required=True)
parser.add_argument("--browser")
args=parser.parse_args()
root=Path(args.site).resolve()
server=ThreadingHTTPServer(("127.0.0.1",0),functools.partial(SimpleHTTPRequestHandler,directory=root))
threading.Thread(target=server.serve_forever,daemon=True).start()
base=f"http://127.0.0.1:{server.server_port}/gallery/"
catalog=json.loads((root/"index.json").read_text())["items"]
components=json.loads((root/"components/index.json").read_text())["items"]
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=args.browser,args=["--no-sandbox","--enable-unsafe-swiftshader"])
    page=b.new_page(viewport={"width":1366,"height":850},accept_downloads=True)
    errors=[]
    page.on("pageerror",lambda error:errors.append(str(error)))
    page.goto(base)
    page.locator(".card").first.wait_for()
    use=page.get_by_role("combobox",name="家具用途")
    style=page.get_by_role("combobox",name="家具风格")
    search=page.get_by_role("searchbox")
    assert page.locator(".card").count()==len(catalog)
    assert 2<=use.locator("option").count()<=11
    results={}
    for option in use.locator("option").all()[1:]:
        key=option.get_attribute("value")
        use.select_option(key)
        ids=[a.get_attribute("href") for a in page.locator(".cards .card").all()]
        assert ids and not any(x in results for x in ids)
        results.update({i:key for i in ids})
    assert len(results)==len(catalog)
    assert results["#furniture/dot-star-moon-lamp"]==results["#furniture/dot-xianju-lotus-lamp"]==results["#furniture/dot-xianju-stone-lantern"]=="lighting"
    use.select_option("")
    style.select_option("chinese-classical")
    chinese={a.get_attribute("href") for a in page.locator(".cards .card").all()}
    assert len(chinese)==27
    style.select_option("xianxia")
    fantasy={a.get_attribute("href") for a in page.locator(".cards .card").all()}
    assert len(fantasy)==3 and not chinese.intersection(fantasy)
    assert fantasy=={"#furniture/dot-xianju-alchemy-cauldron","#furniture/dot-xianju-lotus-lamp","#furniture/dot-xianju-meditation-seat"}
    style.select_option("european")
    assert page.locator(".card").count()==0
    assert page.get_by_text("欧式经典家具暂未收录。").is_visible()
    assert page.get_by_role("link",name="查看已收录的欧式建筑构件").get_attribute("href")=="./components.html?style=european"
    use.select_option("lighting")
    style.select_option("modern")
    assert page.locator(".card").count()==1
    assert "星眠" in page.locator(".card").inner_text()
    style.select_option("xianxia")
    assert page.locator(".card").count()==1
    search.fill("落地灯")
    assert page.locator(".card").count()==1
    assert "照月" in page.locator(".card").inner_text()
    search.fill("")
    use.select_option("")
    style.select_option("")
    page.screenshot(path=str(root.parent/"facets-desktop.png"))
    page.locator("#nav-houses").click()
    page.locator(".card").first.wait_for()
    assert page.get_by_role("combobox",name="家具风格").count()==0
    assert page.get_by_role("combobox",name="作品类型").count()==1
    page.locator("#nav-furniture").click()
    page.locator(".card").first.wait_for()
    assert use.input_value()==style.input_value()==""
    assert page.locator(".card").count()==len(catalog)
    page.get_by_role("link",name="构件馆",exact=True).click()
    page.locator("#native-stage[data-ready]").wait_for()
    assert page.locator("#native-rows button").count()==len(components)
    page.locator("#native-style").select_option("chinese-classical")
    ancient={a.get_attribute("data-id") for a in page.locator("#native-rows button").all()}
    assert len(ancient)==14
    page.locator("#native-style").select_option("xianxia")
    magic={a.get_attribute("data-id") for a in page.locator("#native-rows button").all()}
    assert magic=={"fantasy.spirit-crystal","fantasy.formation"}
    assert not ancient.intersection(magic)
    page.goto(base+"components.html?style=european")
    page.locator("#native-rows button").first.wait_for()
    assert page.locator("#native-style").input_value()=="european"
    assert page.locator("#native-rows button").count()==7
    page.locator('[data-id="window.euro-arch"]').click()
    page.locator('#native-stage[data-ready="window.euro-arch"]').wait_for(timeout=60000)
    with page.expect_download() as d:
        page.get_by_role("link",name="下载构件描述 JSON").click()
    assert json.loads(Path(d.value.path()).read_text())["id"]=="window.euro-arch"
    assert not errors,errors
    mobile=b.new_page(viewport={"width":390,"height":844},is_mobile=True,has_touch=True)
    mobile.goto(base)
    mobile.locator(".card").first.wait_for()
    assert mobile.evaluate("document.documentElement.scrollWidth <= innerWidth")
    mobile.get_by_role("combobox",name="家具用途").select_option("lighting")
    mobile.get_by_role("combobox",name="家具风格").select_option("xianxia")
    assert mobile.locator(".card").count()==1
    mobile.screenshot(path=str(root.parent/"facets-mobile.png"))
    b.close()
    print(f"PASS: {len(catalog)} furniture / {len(set(results.values()))} groups; combined filters, search, view reset, mobile, {len(components)} components and European window JSON")
