"""Local only. Reject malformed, oversized and cross-site searches without a provider request."""
import subprocess,os,secrets,time,requests
base="http://localhost:3493"
env=dict(PATH=os.environ["PATH"],HOME=os.environ["HOME"],NEXTAUTH_URL=base,NEXTAUTH_SECRET=secrets.token_hex(36),DATABASE_URL="postgresql://localhost:55437/unused",VERCEL_ENV="development")
server=subprocess.Popen(["node_modules/.bin/next","start","-H","127.0.0.1","-p","3493"],env=env,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
try:
    time.sleep(3)
    def expect(status,body="{}",origin=base,mime="application/json"):
        r=requests.post(base+"/api/v1/search",headers={"Origin":origin,"Content-Type":mime},data=body,timeout=6)
        assert r.status_code==status,r.status_code
        assert "no-store" in r.headers["cache-control"]
    expect(403,origin="https://other.example")
    expect(415,mime="text/plain")
    expect(400,"x"*2500)
    for _ in range(29):
        expect(400)
    expect(429)
    print("Origin, content type, size, validation, cache and short-term request limit passed.")
finally:
    server.terminate()
    server.wait(timeout=10)
