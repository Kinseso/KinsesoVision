interface D1PreparedStatement {
 first<T=Record<string,any>>(key?:string):T|undefined
 all<T=Record<string,any>>():{results:T[]}
 run():{meta:{changes:number}}
}
interface D1Database{
 prepare(sql:string):{bind(...v:any[]):D1PreparedStatement}
 batch(items:D1PreparedStatement[]):{meta:{changes:number}}[]
}
interface R2Bucket{
 head(k:string):Promise<unknown>
 put(k:string,v:ArrayBuffer|string,opts?:unknown):Promise<void>
 get(k:string):Promise<{body:Uint8Array<ArrayBuffer>,size:number,uploaded:Date,arrayBuffer():Promise<ArrayBuffer>}|null>
 delete(k:string):Promise<void>
}
