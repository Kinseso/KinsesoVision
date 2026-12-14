"""Run against an optimized build in a new, disposable Chromium context."""
import os
import secrets
import subprocess
import time
from playwright.sync_api import sync_playwright

base = "http://localhost:3459"
env = dict(PATH=os.environ["PATH"], HOME=os.environ["HOME"], NEXTAUTH_URL=base,
           NEXTAUTH_SECRET=secrets.token_hex(36), VERCEL_ENV="development",
           DATABASE_URL="postgresql://localhost:55437/unused")
server = subprocess.Popen(["node_modules/.bin/next", "start", "-H", "127.0.0.1", "-p", "3459"],
                          env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
try:
    time.sleep(3)
    with sync_playwright() as driver:
        browser = driver.chromium.launch(executable_path="/usr/bin/chromium")
        context = browser.new_context()
        context.route("**/*", lambda r: r.continue_() if r.request.url.startswith(base + "/") else r.abort())
        secret = secrets.token_hex(20)

        def open_editor():
            tab = context.new_page()
            tab.set_default_timeout(12000)
            tab.on("dialog", lambda dialog: dialog.accept())
            assert tab.goto(base + "/studio/local").status == 200
            tab.wait_for_function("document.querySelector('#studio canvas')?.width===720")
            editor = tab.locator("#studio")
            editor.get_by_role("checkbox").check()
            editor.get_by_text("Encrypted backup & recovery", exact=True).click()
            return editor

        def action(editor, button, result):
            editor.get_by_label("Backup passphrase").fill(secret)
            editor.get_by_role("button", name=button, exact=True).click()
            editor.get_by_text(result, exact=False).wait_for()

        first = open_editor()
        first.get_by_label("Headline").fill("Original draft")
        action(first, "Start autosave", "Encrypted recovery saved")
        second = open_editor()
        action(second, "Recover last save", "Project restored.")
        assert second.get_by_label("Headline").input_value() == "Original draft"
        second.get_by_label("Headline").fill("More recent draft")
        action(second, "Start autosave", "Encrypted recovery saved")
        first.get_by_label("Headline").fill("Stale revision")
        first.get_by_text("Autosave stopped.", exact=False).wait_for()
        action(first, "Recover last save", "Project restored.")
        assert first.get_by_label("Headline").input_value() == "More recent draft"
        first.get_by_role("button", name="Delete recovery copy").click()
        first.get_by_text("Recovery copy deleted.", exact=False).wait_for()
        second.get_by_label("Headline").fill("Do not revive a deleted draft")
        second.get_by_text("Autosave stopped.", exact=False).wait_for()
        action(first, "Recover last save", "No recovery copy")
        print("Concurrent tab overwrite and stale recovery after deletion rejected.")
        browser.close()
finally:
    server.terminate()
    server.wait(timeout=12)
