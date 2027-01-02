// Read the actual exported static directory without evaluating React, NextAuth or browser modules.
const {readFileSync}=require("node:fs")
const {resolve}=require("node:path")
const ts=require("typescript")
const origin="https://www.kinsesogroups.co.uk"
function directoryItems(source=readFileSync(resolve(__dirname,"../app/Directory.tsx"),"utf8")){
 const file=ts.createSourceFile("Directory.tsx",source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX)
 const fail=message=>{throw Error("Invalid static directory: "+message)}
 const unwrap=node=>{
  while(node&&((ts.isAsExpression(node)||ts.isSatisfiesExpression(node)||ts.isParenthesizedExpression(node))))node=node.expression
  return node
 }
 const tuple=(node,size)=>{
  const array=unwrap(node)
  if(!array||!ts.isArrayLiteralExpression(array)||size!==undefined&&array.elements.length!==size)return fail("expected "+(size??"an")+" item array")
  return array.elements
 }
 const literal=node=>ts.isStringLiteral(node)||ts.isNoSubstitutionTemplateLiteral(node)?node.text:fail("expected literal string")
 const definitions=file.statements.filter(ts.isVariableStatement).filter(node=>node.modifiers?.some(m=>m.kind===ts.SyntaxKind.ExportKeyword))
   .flatMap(node=>[...node.declarationList.declarations]).filter(node=>ts.isIdentifier(node.name)&&node.name.text==="groups")
 if(definitions.length!==1)return fail("one exported groups declaration is required")
 const paths=new Set()
 const items=tuple(definitions[0].initializer).flatMap(group=>{
  const [label,icon,entries]=tuple(group,3),name=literal(label)
  if(!name.trim()||!ts.isIdentifier(icon))return fail("invalid group")
  return tuple(entries).map(item=>{
   const [title,path]=tuple(item,2),nameOfItem=literal(title),url=literal(path)
   if(!nameOfItem.trim()||!url.startsWith("/")||url.startsWith("//")||url.includes("\\")||url.includes("#"))return fail("invalid item destination")
   const parsed=new URL(url,origin)
   if(parsed.origin!==origin||parsed.username||parsed.password||(parsed.pathname==="/api"||parsed.pathname.startsWith("/api/"))||parsed.pathname+parsed.search!==url)return fail("unsafe or noncanonical destination")
   if(!/^\/[a-z0-9/-]*$/.test(parsed.pathname)||(parsed.search&&
      (parsed.pathname!=="/trust/creators"||[...parsed.searchParams.keys()].length!==1||!/^[-a-z]+$/.test(parsed.searchParams.get("view")||""))))return fail("unexpected path or query")
   if(paths.has(url))return fail("duplicate menu destination")
   paths.add(url)
   return {group:name,title:nameOfItem,path:url}
  })
 })
 if(!items.length)return fail("empty directory")
 return items
}
module.exports={directoryItems}
