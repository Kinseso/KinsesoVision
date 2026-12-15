"""Exercises the checkout hold and multilingual transcript with synthetic inputs and no server writes."""
import os, secrets, subprocess, sys, time
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright

live = "--live" in sys.argv
origin = "https://www.kinsesogroups.co.uk" if live else "http://localhost:3468"
server = None
if not live:
    env = dict(PATH=os.environ["PATH"], HOME=os.environ["HOME"], NEXTAUTH_URL=origin,
               NEXTAUTH_SECRET=secrets.token_hex(36), VERCEL_ENV="development",
               DATABASE_URL="postgresql://localhost:55437/unused")
    server = subprocess.Popen(["node_modules/.bin/next","start","-H","127.0.0.1","-p","3468"],
                              env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(3)
try:
 with sync_playwright() as pw:
    proxy=os.getenv("HTTPS_PROXY") if live else None
    browser=pw.chromium.launch(executable_path="/usr/bin/chromium",proxy={"server":proxy} if proxy else None)
    for width in (320,390,1366):
        page=browser.new_page(viewport=dict(width=width,height=850),service_workers="block")
        page.set_default_timeout(12000)
        errors=[]
        def intercept(route):
            request=route.request
            if request.method!="GET" or not request.url.startswith((origin+"/","blob:","data:")):
                errors.append((request.method,urlsplit(request.url).hostname))
                return route.abort()
            route.continue_()
        page.route("**/*",intercept)
        page.on("pageerror",lambda e:errors.append(type(e).__name__))
        page.on("response",lambda r:errors.append((urlsplit(r.url).path,r.status)) if r.status>=400 else None)
        page.on("dialog",lambda d:d.accept())
        main=page.locator("main")
        def button(name):return main.get_by_role("button",name=name,exact=True)
        def label(name):return main.get_by_label(name,exact=True)
        def go(path):
            assert page.goto(origin+path,wait_until="load").status==200,path
            main.wait_for()
            page.wait_for_load_state("networkidle")
        def check():
            assert page.evaluate("document.documentElement.scrollWidth<=innerWidth"),page.url
            assert not errors,errors
        go("/kinseso-token")
        main.get_by_role("heading",name="No public sale or trading").wait_for()
        main.get_by_text("Received an offer",exact=False).click()
        main.get_by_text("Do not sign a wallet request",exact=False).wait_for()
        assert not main.locator('form,a[href^="http"],input').count()
        check()
        for action,message in [("Someone sent me an address","There is no official contract"),("I connected my wallet","Disconnecting alone"),("I sent money","Contact your bank"),("I shared a recovery phrase","Treat that wallet")]:
            button(action).click()
            main.locator("#offer-advice").get_by_text(message,exact=False).wait_for()
            assert button(action).get_attribute("aria-pressed")=="true"
            check()
        button("Clear selection").click()
        assert not main.locator("#offer-advice").inner_text()
        status=page.request.get(origin+"/api/v1/token-status")
        assert status.status==200 and "no-store" in status.headers["cache-control"]
        data=status.json()
        assert data["contractAddress"] is None and data["network"] is None and data["listings"]==[]
        assert all(data[key] is False for key in ("saleEnabled","tradingEnabled","walletConnection"))
        print(width,"token guidance, reset and official status passed")
        for path in ("/payments","/pricing"):
            go(path)
            assert not main.locator('form[action*="checkout"],a[href*="buy.stripe.com"],a[href*="checkout.stripe.com"]').count()
            if path=="/payments":
                main.get_by_text("Card payments are currently unavailable",exact=False).wait_for()
                main.get_by_role("link",name="Compare subscription plans",exact=True).wait_for()
            check()
        print(width,"public checkout hold and comparison links passed")
        go("/studio/local")
        main.get_by_text("Build a storyboard from a brief or script").click()
        main.get_by_role("combobox",name="Starting point").select_option("script")
        label("Script lines").fill("Opening · café\nالختام · 你好")
        button("Use this storyboard").click()
        main.get_by_text("Review caption timing",exact=True).click()
        assert button("Save timed transcript").is_disabled()
        main.get_by_role("checkbox").check()
        button("Approve scene").click()
        assert button("Save timed transcript").is_disabled()
        main.get_by_role("button",name="Edit scene 2 · ",exact=False).click()
        page.wait_for_function("document.activeElement.id==='scene-caption'")
        page.locator("#scene-caption").fill("   ")
        button("Approve scene").click()
        with page.expect_download() as copy:button("Save timed transcript").click()
        text=copy.value.path().read_text(encoding="utf-8")
        assert "00:03 – 00:06" in text and "Opening · café" in text and "الختام · 你好" in text
        page.locator("#scene-caption").fill("Revised")
        assert button("Save timed transcript").is_disabled()
        check()
        print(width,"keyboard focus, multilingual script fallback, transcript export and approval reset passed")
        page.close()
    browser.close()
finally:
 if server:
    server.terminate()
    server.wait(timeout=10)
