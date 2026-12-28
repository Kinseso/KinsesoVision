"""Offline, bounded metadata crawl. Review the snapshot before release. No client-controlled URLs."""
from collections import deque
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlsplit, urljoin
import json, re, time
from bs4 import BeautifulSoup
from protego import Protego
import requests

NAME = "KinsesoSearch"
HEADERS = {"User-Agent": NAME + "/1.0 (+https://www.kinsesogroups.co.uk/browser)"}
OUTPUT = Path(__file__).resolve().parents[2]/"app/browser-engine/index.json"
OWN = "https://www.kinsesogroups.co.uk"
GOV = "https://www.gov.uk"
OWN_PATHS = ("/ /blog /map /trust /trust/connect /trust/securestream /trust/evidence-vault /trust/demo "
             "/trust/ksee /trust/faq /trust/pricing /blog/first-clip /blog/compare-cover /blog/recording-check /blog/first-order").split()
GOV_PATHS = ("/browse/driving /browse/visas-immigration /browse/business /browse/working /browse/education "
             "/browse/benefits /browse/housing-local-services /browse/abroad /browse/tax /browse/births-deaths-marriages "
             "/innovator-founder-visa /graduate-visa /student-visa /apply-uk-visa /check-mot-status /check-vehicle-tax "
             "/set-up-business /register-to-vote /bank-holidays /minimum-wage-rates /find-a-job /uk-passport").split()

def allowed(url, root):
    u = urlsplit(url)
    if u.scheme != "https" or u.netloc != urlsplit(root).netloc or u.query or u.fragment:
        return False
    if root == OWN:
        return u.path in OWN_PATHS
    return root == GOV and (u.path in GOV_PATHS or bool(re.fullmatch(r"/browse/[a-z0-9-]+/[a-z0-9-]+", u.path)))

def read(url, mime):
    with requests.get(url, headers=HEADERS, stream=True, timeout=(5,9), allow_redirects=False) as r:
        if r.status_code != 200 or r.headers.get("Content-Type","").split(";")[0] != mime:
            raise ValueError("HTTP " + str(r.status_code))
        data = bytearray()
        for chunk in r.iter_content(16384):
            data.extend(chunk)
            if len(data)>1_000_000:
                raise ValueError("size limit")
        return data.decode("utf8","replace"),r.headers.get("X-Robots-Tag","")

def parse(html, rules, url):
    page = BeautifulSoup(html,"html.parser")
    rules += " " + " ".join(m.get("content","") for m in page.select("meta[name]") if m["name"].lower() in ("robots",NAME.lower()))
    rules = set(re.findall(r"[a-z]+",rules.lower()))
    if "none" in rules or "noindex" in rules or "nosnippet" in rules or "noarchive" in rules:
        return None,[]
    desc = page.select_one('meta[name="description"], meta[property="og:description"]')
    if not page.title or not desc:
        return None,[]
    def clean(text,limit):
        return " ".join(text.split())[:limit]
    row = dict(title=clean(page.title.get_text(" "),110), url=url, snippet=clean(desc.get("content",""),280))
    links = [] if "nofollow" in rules else [urljoin(url,a["href"]) for a in page.select("main a[href]") if "nofollow" not in a.get("rel",[])]
    return row,links

def crawl(root, seeds, budget):
    robots = Protego.parse(read(root+"/robots.txt","text/plain")[0])
    delay = max(1.0,robots.crawl_delay(NAME) or 0)
    if delay>15:
        raise ValueError("Check origin crawl delay")
    todo = deque(root+p for p in seeds)
    seen, rows = set(), []
    while todo and len(seen)<budget:
        url = todo.popleft()
        if url in seen or not allowed(url,root) or not robots.can_fetch(url,NAME):
            continue
        seen.add(url)
        time.sleep(delay)
        try:
            item,links = parse(*read(url,"text/html"),url)
        except (requests.RequestException,ValueError) as e:
            print("Skipped",url,type(e).__name__)
            if "HTTP 429" in str(e) or "HTTP 403" in str(e):
                break
            continue
        if item and item["title"] and item["snippet"]:
            rows.append(item)
            todo.extend(links)
    print(root,len(rows),"indexed from",len(seen),"attempts")
    return rows

if __name__=="__main__":
    local = crawl(OWN,OWN_PATHS,len(OWN_PATHS))
    gov = crawl(GOV,GOV_PATHS,76)
    if len(local)<8 or len(gov)<18:
        raise SystemExit("Incomplete crawl. Previous index kept.")
    rows = sorted(local+gov,key=lambda r:r["url"])
    result = dict(date=datetime.now(timezone.utc).date().isoformat(),pages=rows)
    temp=OUTPUT.with_suffix(".tmp")
    temp.write_text(json.dumps(result,ensure_ascii=False,indent=2)+"\n")
    temp.replace(OUTPUT)
