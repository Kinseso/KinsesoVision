"""Fresh cluster only. Rehearse a cold restore without touching any existing PGDATA."""
import os,subprocess,tempfile,shutil,secrets,hashlib
from pathlib import Path
bins=Path(os.environ["QA_PG_BIN"]).resolve()
assert os.environ.get("TRUSTCLOUD_DISPOSABLE_POSTGRES")=="yes"
with tempfile.TemporaryDirectory() as temp:
 root=Path(temp)
 src=root/"seed"
 dest=root/"restored"
 env=dict(HOME=temp,PATH=os.environ["PATH"],LANG="C")
 def command(name,*args):
  subprocess.run([bins/name,*args],env=env,check=True,stdout=subprocess.DEVNULL)
 command("initdb","-D",src,"-U","qa","--auth-local=trust","--auth-host=reject","-E","UTF8")
 key=secrets.token_hex(16)
 clip=Path("tests/test.webm").read_bytes()
 for folder in (src,dest):
  if folder==dest:
   assert not (src/"postmaster.pid").exists()
   shutil.copytree(src,dest)
  command("pg_ctl","-D",folder,"-l",root/"log","-o",f"-h '' -p 55439 -k {temp}","-w","start")
  try:
   local=dict(env,DATABASE_URL=f"postgresql://qa@localhost:55439/postgres?host={temp}",QA_TOKEN=key,QA_INSERT=str(int(folder==src)))
   subprocess.run(["node","-e", """
const prisma=new (require('@prisma/client').PrismaClient)()
const assert=require('node:assert/strict')
const clip=require('node:fs').readFileSync('tests/test.webm')
const id=process.env.QA_TOKEN
;(async()=>{
 if(process.env.QA_INSERT==='1'){
   await prisma.$executeRaw`CREATE TABLE fixture(id text primary key, bytes bytea, protected boolean)`
   await prisma.$executeRaw`INSERT INTO fixture VALUES(${id},${clip},true)`
 }
 const [row]=await prisma.$queryRaw`SELECT id,bytes,protected FROM fixture`
 assert.equal(row.id,id);assert.equal(row.protected,true);assert.ok(clip.equals(Buffer.from(row.bytes)))
})().finally(()=>prisma.$disconnect())
"""],env=local,check=True)
  finally:
   command("pg_ctl","-D",folder,"-w","stop")
 print('Synthetic cold restore passed. Matching fixture ID, preservation flag and bytes. SHA256',hashlib.sha256(clip).hexdigest())
