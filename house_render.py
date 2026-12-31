"""Offline capture for the residence library. All paths point to trusted local tools."""
import base64
import json
import os
from pathlib import Path
import subprocess
import sys

REVISION = "aa460a03fa650ec81dacc50bbbd12505145eefaa"
MODELS_SHA = "2397b6e30dbf526c7dbea96434323a084e525bdaadde2077d8a4480345b6607b"
UPSTREAM = f"https://raw.githubusercontent.com/morty77704/Dream-Workshop/{REVISION}/sdk/architecture/renderer/"


def sdk_root(path):
    root = Path(path).resolve()
    if (root/"sdk/architecture").is_dir():
        root = root/"sdk/architecture"
    if not (root/"renderer/models.json").is_file():
        raise ValueError("请用 --sdk 指定 Dream-Workshop 源码或解压后的 V0.29 建房包")
    return root


def node(src, payload, cwd):
    out = subprocess.run(["node", "-e", src], cwd=cwd, input=json.dumps(payload, allow_nan=False).encode(),
                         capture_output=True, timeout=60)
    if out.returncode:
        raise ValueError(out.stderr.decode("utf8", "replace")[:700])
    return json.loads(out.stdout)


def compile_plan(sdk, plan):
    if (sdk/"dream.cjs").is_file():
        return node("""const p=JSON.parse(require('fs').readFileSync(0,'utf8'));
          process.stdout.write(JSON.stringify(require('./dream.cjs').build(p)))""", plan, sdk)
    return node("""const p=JSON.parse(require('fs').readFileSync(0,'utf8'));
      const {geometry,catalog}=require('./inspect.cjs');
      process.stdout.write(JSON.stringify(geometry.compile(p,catalog)))""", plan, sdk)


def custom_ids(models):
    # Same canonical key as the editor. Never resolve by display name alone.
    return node("""const all=JSON.parse(require('fs').readFileSync(0,'utf8'));
      process.stdout.write(JSON.stringify(all.map(o=>{
        const raw=JSON.stringify(o,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?
          Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
        let a=2166136261,b=5381;
        for(const n of Buffer.from(raw)){a=Math.imul(a^n,16777619);b=Math.imul(b,33)^n}
        return 10000000+(a>>>0)*1048576+(b&1048575)
      })))""", models, Path(__file__).parent)


def launch(pw, sdk):
    tools = sdk.parent/"furniture"
    if (tools/"setup_render.py").is_file():
        sys.path.insert(0, str(tools))
        try:
            from setup_render import launch_browser
        finally:
            sys.path.pop(0)
        return launch_browser(pw)
    path = os.environ.get("DREAM_CHROMIUM_PATH")
    return pw.chromium.launch(executable_path=path or None, args=["--enable-unsafe-swiftshader"])


def preview(page, image=None):
    raw = page.evaluate("""async png=>{
      let src=document.querySelector('#view canvas')
      if(png){src=new Image();src.src='data:image/png;base64,'+png;await src.decode()}
      const c=document.createElement('canvas'),ctx=c.getContext('2d')
      c.width=960;c.height=720
      ctx.fillStyle='#f5f2eb';ctx.fillRect(0,0,c.width,c.height)
      const s=Math.min(c.width/src.width,c.height/src.height)
      ctx.drawImage(src,(c.width-src.width*s)/2,(c.height-src.height*s)/2,src.width*s,src.height*s)
      return c.toDataURL('image/webp',.92).split(',')[1]
    }""", image)
    return base64.b64decode(raw, validate=True)


def public_views(page, sdk, house, models, angle=45):
    native=("native-architecture.cjs","native-landscape.cjs","native-fantasy.cjs","native-surfaces.cjs","native-railings.cjs") if (sdk/"renderer/native-surfaces.cjs").is_file() else ()
    if house.get("version")==22 and not native:raise ValueError("请使用 V0.37 原生构件渲染器")
    for f in (*native, *(("graphics.js", "lot-scene.js", "scene.js") if house.get("lot") else ("graphics.js", "scene.js"))):
        source=(sdk/"renderer"/f).read_text("utf8")
        if f=="graphics.js" and house.get("lot"):source=source.replace("globalThis.DreamGraphics={shell:", "globalThis.DreamGraphics={Tfull:fs,shell:")
        page.add_script_tag(content=source)
    page.evaluate("data=>initDream(data)", dict(project=house, models=models, counts=None))
    views = {}
    floors = list(range(1, len(house["levels"])+1))
    for floor in ([None] if house.get("roof") else []) + floors:
        camera = dict(view="floor" if floor else "exterior", floor=floor, roomIndex=None,
                      angle=35 if floor else angle, zoom=1)
        raw = page.evaluate("camera=>renderDream({camera,width:960,height:720})", camera)
        views[f"floor-{floor}.webp" if floor else "exterior.webp"] = preview(page, raw)
    return views


def editor_views(page, editor, house):
    # Use an isolated offline session. Neither the editor nor its local storage is published.
    page.goto(Path(editor).resolve().as_uri())
    page.locator("#file").set_input_files(dict(name="house.json", mimeType="application/json",
                                              buffer=json.dumps(house, ensure_ascii=False).encode()))
    page.wait_for_function("""()=>!document.querySelector('#outsidePane').hidden ||
        /无效|失败/.test(document.querySelector('#toast').textContent)""")
    if page.locator("#outsidePane").is_hidden():
        raise ValueError("编辑器未接受存档，请在本地复核")
    with page.expect_download() as event:
        page.locator("#save").evaluate("b=>b.click()")
    saved = json.loads(event.value.path().read_bytes())
    inputs = house.get("levels", [house])
    outputs = saved.get("levels", [saved])
    if len(inputs) != len(outputs):
        raise ValueError("回读楼层数量变化")
    for before, after in zip(inputs, outputs):
        if [r[0] for r in before["items"]] != [r[0] for r in after["items"]]:
            raise ValueError("回读时存在家具丢失")
    if house.get("lot") != saved.get("lot"):
        raise ValueError("回读时庭院数据变化")
    views = {}
    if saved.get("roof"):
        page.evaluate("()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true))))")
        views["exterior.webp"] = preview(page)
    for floor in range(len(inputs), 0, -1):
        page.click("#levelDown")
        page.wait_for_function("()=>!document.body.classList.contains('outside')")
        page.evaluate("()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true))))")
        views[f"floor-{floor}.webp"] = preview(page)
    return saved, views


def capture(browser, sdk, house, models, editor=None, angle=45):
    page = browser.new_page(offline=True, reduced_motion="reduce", service_workers="block",
                            viewport={"width":1260, "height":790})
    page.set_default_timeout(180000)
    errors = []
    page.on("pageerror", lambda exc: errors.append(str(exc)))
    try:
        if editor:
            saved, views = editor_views(page, editor, house)
            if "levels" in saved and not saved.get("customFurniture"):
                # A single active storey in the editor still shows surrounding floor shells.
                page.goto("about:blank")
                views = public_views(page, sdk, saved, models, angle)
        else:
            if house.get("version") != 20 or house.get("customFurniture"):
                raise ValueError("旧存档或自定义家具住宅需要 --editor 指定本地 V0.34 编辑器")
            views = public_views(page, sdk, house, models, angle)
            saved = house
        if errors:
            raise ValueError(str(errors[:2]))
        if any(not raw.startswith(b"RIFF") or raw[8:12] != b"WEBP" or len(raw)<2700 for raw in views.values()):
            raise ValueError("预览图异常，请检查 WebGL")
        return saved, views
    finally:
        page.close()
