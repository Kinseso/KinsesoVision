"""Use two independent Chromium tabs sharing one disposable IndexedDB origin."""
import subprocess
from playwright.sync_api import sync_playwright

source = subprocess.check_output(["node", "-e", """
const fs=require("node:fs"),ts=require("typescript")
const code=fs.readFileSync("trust/lib/spool.ts","utf8")
console.log(ts.transpile(code,{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}))
"""],text=True)
with sync_playwright() as driver:
    browser=driver.chromium.launch(executable_path="/usr/bin/chromium")
    context=browser.new_context()
    context.route("**/*",lambda r:r.fulfill(content_type="text/html",body="<title>Offline queue</title>"))
    a,b=context.new_page(),context.new_page()
    for page in (a,b):
        page.goto("https://recording.test/")
        page.evaluate("""async code=>{
          const {spool}=await import(URL.createObjectURL(new Blob([code],{type:'text/javascript'})))
          window.q=await spool('first','one')
          window.other=await spool('second','one')
          window.save=s=>q.add({capture:123,motion:0,data:new Blob([s])})
        }""",source)
    a.evaluate("async()=>{window.first=await save('first')}")
    assert b.evaluate("async()=>{try{await save('collision')}catch(e){return e.name}}")=="ConstraintError"
    assert b.evaluate("async()=> (await q.all())[0].data.text()")=="first"
    assert b.evaluate("async()=> (await other.all()).length")==0
    assert b.evaluate("async()=>q.remove((await q.all())[0])")
    b.evaluate("async()=>{window.newer=await save('replacement')}")
    assert not a.evaluate("async()=>q.remove(first)")
    assert not a.evaluate("async()=>q.remove({capture:123})")
    assert a.evaluate("async()=> (await q.all())[0].data.text()")=="replacement"
    assert b.evaluate("async()=>await q.remove(newer)&&await q.remove(newer)")
    assert a.evaluate("async()=> (await q.all()).length")==0
    browser.close()
    print("Two tabs, collision, owner isolation, stale confirmations, legacy receipt and repeat cleanup passed.")
