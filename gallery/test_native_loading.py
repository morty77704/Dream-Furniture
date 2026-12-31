"""Test native-only cold loads without builtin model assets and actual rendered frames."""
from pathlib import Path
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
import argparse, functools, io, threading, time
from PIL import Image, ImageChops
from playwright.sync_api import sync_playwright

parser=argparse.ArgumentParser()
parser.add_argument("--site", required=True)
parser.add_argument("--before", help="Optional unmodified build for comparative timing.")
parser.add_argument("--browser")
parser.add_argument("--shots")
args=parser.parse_args()

def host(path):
    server=ThreadingHTTPServer(("127.0.0.1",0),functools.partial(SimpleHTTPRequestHandler,directory=str(Path(path).resolve())))
    threading.Thread(target=server.serve_forever,daemon=True).start()
    return f"http://127.0.0.1:{server.server_port}/gallery/"

def render(page, identifier, shot=None):
    page.locator(f'#native-stage[data-ready="{identifier}"]').wait_for(timeout=45000)
    page.evaluate("new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))")
    raw=page.locator("#native-stage canvas").screenshot()
    image=Image.open(io.BytesIO(raw)).convert("RGB")
    colors=image.getcolors(maxcolors=500000)
    assert colors and len(colors)>32, "blank or failed WebGL frame"
    if shot:
        out=Path(args.shots);out.mkdir(parents=True,exist_ok=True)
        (out/shot).write_bytes(raw)
    return image

def cold(browser, url, *, mode=None):
    context=browser.new_context(viewport={"width":390,"height":844},is_mobile=True,has_touch=True)
    page=context.new_page()
    requests=[]
    page.on("request",lambda r:requests.append(r.url))
    if mode=="block":
        page.route("**/models.json",lambda r:r.abort())
    if mode=="delay":
        def delay(r):
            # Controlled artificial latency, not an estimate of real-world mobile transfer.
            time.sleep(1.5);r.continue_()
        page.route("**/models.json",delay)
    start=time.monotonic()
    page.goto(url+"components.html?style=european#window.euro-arch",wait_until="domcontentloaded")
    return context,page,requests,start

with sync_playwright() as p:
    b=p.chromium.launch(executable_path=args.browser,args=["--no-sandbox","--enable-unsafe-swiftshader"])
    site=host(args.site)
    if args.before:
        before=host(args.before)
        c,page,req,start=cold(b,before,mode="block")
        page.get_by_text("三维预览未能加载",exact=False).wait_for(timeout=45000)
        assert any(x.endswith("/models.json") for x in req)
        c.close()
        c,page,req,start=cold(b,before,mode="delay")
        render(page,"window.euro-arch")
        print("baseline simulated delay cold frame seconds",round(time.monotonic()-start,3),"model requests",sum(x.endswith("/models.json") for x in req),flush=True)
        c.close()
    c,page,req,start=cold(b,site,mode="delay")
    render(page,"window.euro-arch")
    print("optimized simulated delay cold frame seconds",round(time.monotonic()-start,3),"model requests",sum(x.endswith("/models.json") for x in req),flush=True)
    assert not any(x.endswith("/models.json") for x in req)
    c.close()
    c,page,req,start=cold(b,site,mode="block")
    shot=lambda name:name if args.shots else None
    first=render(page,"window.euro-arch",shot("arch.png"))
    page.get_by_role("button",name="正面").click()
    frontal=render(page,"window.euro-arch",shot("arch-front.png"))
    assert ImageChops.difference(first,frontal).getbbox(), "angle change did not render"
    page.locator('[data-id="floor.euro-marble"]').click()
    surface=render(page,"floor.euro-marble",shot("floor.png"))
    page.locator("#native-variant").select_option("1")
    changed=render(page,"floor.euro-marble",shot("floor-variant.png"))
    assert ImageChops.difference(surface,changed).getbbox(), "variant did not render"
    page.locator("#native-style").select_option("xianxia")
    page.locator('[data-id="fantasy.spirit-crystal"]').click()
    render(page,"fantasy.spirit-crystal",shot("crystal.png"))
    page.locator("#native-style").select_option("chinese-classical")
    page.locator('[data-id="landscape.plum"]').click()
    render(page,"landscape.plum",shot("plum.png"))
    assert not any(x.endswith("/models.json") for x in req), req
    # Load builtin on the same document after native rendering; failure must
    # not poison graphics, and a later retry must still succeed.
    failed=page.evaluate("""async()=>{const m=await import('./house3d.js');try{await m.getBuiltinModel(4,'test');return false}catch{return true}}""")
    assert failed
    page.unroute("**/models.json")
    payload=page.evaluate("""async()=>{const m=await import('./house3d.js');const v=await m.getBuiltinModel(4,'test');return {format:v.format,id:v.id}}""")
    assert payload=={"format":"dream-builtin-mesh/1","id":4}
    assert sum(x.endswith("/graphics.js") for x in req)==1, req
    # House pages still load their real models, including the European example.
    page.goto(site+"#houses/white-stone-manor-beta")
    page.locator(".stage.ready canvas").wait_for(timeout=90000)
    page.evaluate("new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))")
    im=Image.open(io.BytesIO(page.locator(".stage.ready canvas").screenshot())).convert("RGB")
    assert len(im.getcolors(500000))>32
    assert any(x.endswith("/models.json") for x in req)
    c.close()
    c=b.new_context(viewport={"width":390,"height":844},is_mobile=True,has_touch=True)
    page=c.new_page()
    page.route("**/graphics.js",lambda r:r.fulfill(status=200,content_type="text/javascript",body="void 0;"))
    page.goto(site+"components.html?style=european")
    page.get_by_text("资源校验失败",exact=False).wait_for(timeout=45000)
    c.close()
    c=b.new_context(viewport={"width":390,"height":844},is_mobile=True,has_touch=True)
    page=c.new_page()
    page.route("**/models.json",lambda r:r.fulfill(status=200,content_type="application/json",body="{}"))
    page.goto(site+"components.html?style=european#window.euro-arch")
    render(page,"window.euro-arch")
    result=page.evaluate("""async()=>{const m=await import('./house3d.js');try{await m.getBuiltinModel(4);return ''}catch(e){return e.message}}""")
    assert "资源校验失败" in result
    c.close()
    b.close()
    print("PASS: native geometry, camera, variant, fantasy and landscape without models.json; failed model load retry, shared graphics, European house",flush=True)
