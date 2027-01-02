const {test}=require("node:test")
const assert=require("node:assert/strict")
const {readFileSync}=require("node:fs")
const {createHash}=require("node:crypto")

test("TrustCloud concept art is the approved original and retains full dimensions",()=>{
 const png=readFileSync("public/trustcloud/concept-illustration.png")
 assert.equal(createHash("sha256").update(png).digest("hex"),"013132f12be5535c59ba1b7b34db18d3b2407dc72bc70040743a24fb4db22649")
 assert.equal(png.readUInt32BE(16),1536)
 assert.equal(png.readUInt32BE(20),1024)
})

test("Public TrustCloud landing distinguishes concept art from proven recovery",()=>{
 const site=readFileSync("trust/app/site.tsx","utf8")
 const home=site.slice(site.indexOf("function Home()"),site.indexOf("function Info("))
 const figure=home.match(/<figure className="trust-concept">[\s\S]*?<\/figure>/)?.[0]
 assert.ok(figure)
 assert.match(figure,/CONCEPT ILLUSTRATION/)
 assert.match(figure,/not a screenshot of the live product or a tested hardware setup/)
 assert.match(figure,/footage that never uploads may be lost/)
 assert.match(figure,/src="\/trustcloud\/concept-illustration\.png"/)
 assert.match(figure,/alt="Concept mockup/)
 assert.match(figure,/width=\{1536\}/)
 assert.match(figure,/height=\{1024\}/)
 assert.match(figure,/loading="lazy"/)
 const style=readFileSync("trust/style.css","utf8")
 assert.match(style,/\.trust-concept img\s*\{[^}]*width:\s*100%;[^}]*height:\s*auto;/)
})
