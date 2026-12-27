"use client"
import {useState,useEffect} from "react"
import {Landing,Access,request} from "@/components/public"
import {Toaster,toast} from "sonner"
import {getSession} from "next-auth/react"
import Ledger from "@/features/ledger"
import {database,Store} from "@/lib/local"
export default function Page(){
const [path,set]=useState(""),[config,configure]=useState({enabled:false,google:false}),[store,connect]=useState<Store>(),[name,identify]=useState("")
useEffect(()=>{
if(process.env.NODE_ENV==="production"&&"serviceWorker" in navigator)navigator.serviceWorker.register("/sw.js").then(r=>{if(r.waiting)toast("Update ready. Close all tabs to apply.")}).catch(()=>toast.error("Offline caching unavailable"))
const page=location.pathname.split("/")[1];set(page)
if(!page)return
if(["features","faq"].includes(page)){location.replace("/#"+page);return}
if(["login","register","reset-password","forgot-password","verify","about","contact","privacy","terms"].includes(page)){request("account").then(configure).catch(()=>{});return}
async function start(){
let owner=page==="demo"?"demo":page==="welcome"?"guest":localStorage.owner||"guest"
if(owner!=="demo"&&page!=="welcome"&&navigator.onLine){
try{const cfg=await request("account");if(cfg.enabled){
const session=await getSession()
if(session?.user){owner=session.user.id!;identify(session.user.name||"");localStorage.owner=owner}
else if(owner!=="guest"){location.replace("/login");return}
}}catch{toast.info("Using local storage")}}
const db=database(owner);await db.demo();connect(db)}
start().catch(e=>toast.error(String(e)))
},[])
return <><Toaster richColors position="top-center"/>{!path?<Landing/>:store?<Ledger store={store} path={path} username={name}/>:["people","dashboard","transactions","demo","welcome","reminders","groups","backup","reports","help","settings","notifications","shared-ledgers","admin"].includes(path)?<div className="center">Opening your ledger…</div>:<Access page={path} {...config}/>}</>}
