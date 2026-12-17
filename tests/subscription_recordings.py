"""Local signed billing events through the app, followed by real Vault requests."""
import hashlib
import hmac
import json
from pathlib import Path
import secrets
import time
import zipfile


def check_subscription(origin, browser, colleague, outsider, directory, secret):
    assert origin == "http://localhost:3456"
    owner = browser.request
    fixtures = Path(directory)
    headers = {"origin": origin}
    api = origin + "/api/v1/"
    billing = origin + "/api/billing/"

    def post(path, **data):
        return owner.post(api + path, headers=headers, data=data, max_redirects=0)

    def result(response):
        assert response.ok, (response.status, response.url.split("?")[0])
        return response.json()["data"]

    def checkout(plan):
        return owner.post(billing + "checkout", headers=headers, form={"plan": plan}, max_redirects=0)

    def deliver(kind, obj):
        event = {"type": kind, "id": "evt_" + secrets.token_hex(12),
                 "livemode": False, "data": {"object": obj}}
        body = json.dumps(event)
        stamp = str(int(time.time()))
        signature = hmac.digest(secret.encode(), (stamp + "." + body).encode(), "sha256").hex()
        response = owner.post(billing + "webhook", data=body,
                              headers={"stripe-signature": f"t={stamp},v1={signature}",
                                       "content-type": "application/json"})
        assert response.status == 200, (kind, response.status)

    def limits(plan, cameras, days):
        account = owner.get(billing + "status").json()
        assert account["plan"] == plan
        quota = result(owner.get(api + "account"))["limits"]
        assert (quota["cameras"], quota["days"]) == (cameras, days)
        assert quota == account["limits"]

    limits("free", 0, 0)
    prices = {}
    for plan in ("essential", "professional", "premium"):
        response = checkout(plan)
        assert response.status == 303, (plan, response.status)
        session = json.loads((fixtures / "checkout.json").read_text())
        assert response.headers["location"] == "https://checkout.stripe.com/test/" + session["id"]
        prices[plan] = session["price"]
        assert checkout(plan).headers["location"] == response.headers["location"]
        assert checkout("essential" if plan != "essential" else "premium").status == 409
        if plan != "premium":
            deliver("checkout.session.expired", session)
            expired = session
    assert len(set(prices.values())) == 3
    deliver("checkout.session.expired", expired)
    assert checkout("premium").headers["location"] == response.headers["location"]
    limits("free", 0, 0)
    print("Checkout reuse, conflicting plan, abandoned sessions and late expiry passed")

    now = int(time.time())
    sub = "sub_localfixture"

    def sync(plan, status, end=now + 30 * 86400):
        item = {"id": "si_fixture", "price": {"id": prices[plan]}, "current_period_end": end}
        state = {"customer": session["customer"], "id": sub, "livemode": False,
                 "status": status, "trial_start": now, "trial_end": now + 14 * 86400,
                 "items": {"data": [item]}}
        (fixtures / "subscription.json").write_text(json.dumps(state))
        action = {"canceled": "deleted", "trialing": "created"}.get(status, "updated")
        deliver("customer.subscription." + action, {"id": sub})

    sync("premium", "trialing")
    limits("premium", 10, 90)
    assert post("billing-portal?plan=essential").status == 403
    sync("premium", "active")
    cameras = [result(post("devices", label=f"Test camera {i}"))["id"] for i in range(10)]
    assert post("devices", label="Excess camera").status == 409
    camera = "devices/" + cameras[-1]
    key = result(post(camera + "/pair"))["key"]
    sample = Path("tests/test.webm").read_bytes()
    digest = hashlib.sha256(sample).hexdigest()
    capture = int(time.time() * 1000)
    metadata = dict(device=cameras[-1], key=key, sha256=digest, bytes=len(sample),
                    sequence=capture, capture=capture)
    ticket = result(post("uploads/init", **metadata))
    upload = "uploads/" + ticket["id"]
    result(owner.put(api + upload + "/bytes", data=sample, headers={
        **headers, "content-type": "video/webm", "x-ticket": ticket["ticket"], "x-device": key}))
    verified = result(post(upload + "/complete", key=key))
    assert verified["status"] == "Verified"
    clip = "evidence/" + ticket["id"]
    saved = result(post(clip + "/save"))
    assert saved["until"] >= capture + 90 * 86400000
    recipient = result(colleague.get(api + "account"))["tenant"]
    seat = result(post("team", label="QA", recipient=recipient))
    report = api + "company/" + seat["id"]
    assert colleague.get(report).ok and outsider.get(report).status == 403

    def check_file():
        info = result(post(clip + "/export"))
        assert info["saved"] and info["sha256"] == digest and info["until"] == saved["until"]
        link = result(post(clip + "/playback"))["url"]
        assert link.startswith("/api/v1/" + clip + "/media?")
        assert owner.get(origin + link).body() == sample
        assert colleague.get(origin + link).status in (403, 404)
        assert outsider.post(api + clip + "/playback", headers=headers, data={}).status in (403, 404)

    check_file()
    print("Business trial, ten-camera limit, verified recording and team isolation passed")
    for plan, count, days in (("professional", 3, 30), ("essential", 1, 7)):
        assert post("billing-portal?plan=" + plan).status == 303
        assert json.loads((fixtures / "change.json").read_text())["price"] == prices[plan]
        sync(plan, "active")
        limits(plan, count, days)
        assert colleague.get(report).status == 403
        assert post("devices/" + cameras[count-1] + "/pair").ok
        assert post("devices/" + cameras[count] + "/pair").status == 403
        assert post(camera + "/heartbeat", key=key).status == 403
        assert post("uploads/init", **metadata).status == 403
        check_file()
    print("Both downgrades preserved bytes and expiry while restricting cameras and reports")

    for step, requests in (("*/complete", ["POST", "PUT", "POST"]),
                           ("*/bytes", ["POST", "PUT"]), ("init", ["POST"])):
        check_interruption(browser, origin, cameras[0], sync, step, requests)
    for status, end in (("past_due", now+86400), ("active", now-1), ("active", now+86400),
                        ("canceled", now+86400)):
        sync("essential", status, end)
        active = status == "active" and end > now
        limits("essential" if active else "free", 1 if active else 0, 7 if active else 0)
        assert post("devices/" + cameras[0] + "/pair").status == (200 if active else 403)
        if not active:
            assert post(clip + "/save").status == 403
        check_file()
    assert all(checkout(plan).status == 409 for plan in prices)
    print("Failed payment, expiry, recovery and cancellation preserved saved evidence. Repeat trials blocked.")


def check_interruption(browser, origin, device, sync, step, expected):
    """Change the subscription just before the app handles one stage of a real upload."""
    page = browser.new_page()
    page.set_default_timeout(18000)
    evidence = origin + "/api/v1/evidence"
    existing = {r["id"] for r in browser.request.get(evidence).json()["data"]}
    assert page.goto(origin + "/trust/app/live?device=" + device, wait_until="networkidle").ok
    assert page.get_by_role("combobox", name="Device", exact=True).input_value() == device
    uploads = []

    def lose_access(route):
        sync("essential", "past_due")
        route.continue_()

    target = "**/api/v1/uploads/" + step
    page.route(target, lose_access, times=1)
    page.on("request", lambda r: uploads.append(r.method) if "/api/v1/uploads/" in r.url else None)
    with page.expect_response(target) as completed:
        page.get_by_role("button", name="Record test scene", exact=True).click()
    assert completed.value.status == 403
    alert = page.get_by_role("alert").filter(has_text="Recording stopped. Camera allowance exceeded")
    alert.wait_for()
    # Wait through the first automatic retry interval. Access loss must pause the queue.
    page.wait_for_timeout(2500)
    assert not page.get_by_role("button", name="Stop and disconnect").count()
    assert uploads == expected, (step, uploads)
    assert {r["id"] for r in browser.request.get(evidence).json()["data"]} == existing
    page.get_by_text("Recover pending clips", exact=True).click()
    with page.expect_download() as saved:
        page.get_by_role("button", name="Save local copy").first.click()
    with zipfile.ZipFile(saved.value.path()) as archive:
        digest = hashlib.sha256(archive.read("pending.webm")).hexdigest()
    sync("essential", "active")
    page.get_by_role("button", name="Retry uploads").click()
    page.get_by_text("Recover pending clips", exact=True).wait_for(state="detached")
    assert not alert.count()
    rows = browser.request.get(evidence).json()["data"]
    assert sum(row["sha256"] == digest and row["id"] not in existing for row in rows) == 1
    page.close()
    print(step, "access denial stopped capture, preserved the local backup and verified once on retry")
