"""Actual signed production webhook code with fake Stripe GETs and dedicated loopback PostgreSQL only."""
import os,secrets,shutil,subprocess,sys
from pathlib import Path
if len(sys.argv)!=1 or os.getenv("TRUSTCLOUD_DISPOSABLE_POSTGRES")!="yes":
    raise SystemExit("Explicit disposable loopback PostgreSQL cluster required; no live mode")
for tool in ("createdb","dropdb","psql"):
    if not shutil.which(tool):raise SystemExit("Missing disposable PostgreSQL client: "+tool)
if not Path("node_modules/.bin/prisma").is_file():
    raise SystemExit("Install exact local dependencies before fixture test")
db_name="qa_"+secrets.token_hex(12)
env=dict(PATH=os.environ["PATH"],HOME=os.environ["HOME"],VERCEL_ENV="preview",
         VERCEL_GIT_COMMIT_REF="trustcloud-development",KINSESO_BILLING_MODE="test",
         KINSESO_BILLING_SANDBOX="true",KINSESO_BILLING_ORIGIN="http://localhost:3456",
         TRUSTCLOUD_DISPOSABLE_POSTGRES="yes",DATABASE_URL="postgresql://qa@127.0.0.1:55437/"+db_name)
pg=["--host=127.0.0.1","--port=55437","--username=qa","--no-password"]
subprocess.run(["createdb",*pg,db_name],env=env,check=True)
try:
    def prisma(*args):subprocess.run(["node_modules/.bin/prisma","db",*args],env=env,check=True)
    prisma("push","--skip-generate")
    for name in ("billing-migration","configuration"):
        prisma("execute","--schema","prisma/schema.prisma","--file","scripts/"+name+".sql")
    subprocess.run(["node","tests/local-billing.cjs"],env=env,check=True)
finally:
    subprocess.run(["dropdb",*pg,"--if-exists",db_name],env=env,check=True)
