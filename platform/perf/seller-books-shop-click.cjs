#!/usr/bin/env node
// Seller Books click-to-shop bench: serve two built dist/client trees with /api mocked (a signed-in
// user with one shop; every other /api call answers 404), add a round-trip latency through CDP, open
// /orgs, wait DWELL ms (the user reading the list), click the shop and time until the org layout's
// <nav> shows. Runs alternate before/after. Prints the median and every run, in ms.
// Usage: node platform/perf/seller-books-shop-click.cjs <before dist/client> <after dist/client> [runs=15] [rtt ms=150] [dwell ms=1000]
// Build each side with `pnpm run build` in ventures/seller-books/apps/seller-books and copy dist/ aside.
// docs/history/seller-books-org-prefetch-perf-2026-12-04.md
const http=require("http"),fs=require("fs"),path=require("path");
const {chromium}=require("playwright");
const [,,before,after,runs="15",rtt="150",dwell="1000"]=process.argv;
const me={user:{id:"u1",email:"a@example.com",name:"A"},memberships:[{orgId:"o1",orgName:"Shop One",role:"owner"}],legal:{acceptedAt:"2026-01-01T00:00:00Z"}};
function serve(dir){
 const assets=new Map(fs.readdirSync(path.join(dir,"assets")).map(n=>[n,fs.readFileSync(path.join(dir,"assets",n))]));
 const shell=fs.readFileSync(path.join(dir,"index.html"));
 return new Promise(r=>{const s=http.createServer((q,res)=>{const u=q.url.split("?")[0];
 if(u==="/api/me"){res.setHeader("content-type","application/json");return res.end(JSON.stringify(me));}
 if(u.startsWith("/api/")){res.statusCode=404;res.setHeader("content-type","application/json");return res.end('{"error":"mock"}');}
 // Only the build's own files are served, looked up by name in a listing taken at start, never by
 // joining the request path onto the directory; anything else gets the SPA shell.
 const name=u.startsWith("/assets/")?u.slice(8):"";
 const body=assets.has(name)?assets.get(name):shell;
 res.setHeader("content-type",name.endsWith(".js")?"text/javascript":name.endsWith(".css")?"text/css":"text/html");res.setHeader("cache-control","no-store");res.end(body);
 }).listen(0,()=>r(s));});}
(async()=>{const b=await chromium.launch();const sv={before:await serve(before),after:await serve(after)};const out={before:[],after:[]};
for(let i=0;i<+runs;i++)for(const k of i%2?["after","before"]:["before","after"]){
 const ctx=await b.newContext();const p=await ctx.newPage();const c=await ctx.newCDPSession(p);
 await c.send("Network.enable");await c.send("Network.emulateNetworkConditions",{offline:false,latency:+rtt,downloadThroughput:-1,uploadThroughput:-1});
 await p.goto(`http://127.0.0.1:${sv[k].address().port}/orgs`);await p.getByText("Shop One").waitFor();await p.waitForTimeout(+dwell);
 const t0=Date.now();await p.getByText("Shop One").click();await p.locator("nav a").first().waitFor();out[k].push(Date.now()-t0);await ctx.close();}
const med=a=>{a=[...a].sort((x,y)=>x-y);return a[a.length>>1]};
for(const k of ["before","after"])console.log(k,"median",med(out[k]),"ms  all",out[k].join(","));
await b.close();for(const s of Object.values(sv))s.close();})();
