import {Row,decimal,delta,schema,fmt} from "./finance"
import Papa from "papaparse"
import {z} from "zod"
export function download(data:BlobPart,name:string){
const url=URL.createObjectURL(new Blob([data])),a=document.createElement("a")
a.href=url;a.download="kitna-re-"+name;a.click();setTimeout(()=>URL.revokeObjectURL(url),5000)}
async function key(password:string,salt:Uint8Array<ArrayBuffer>){
const raw=await crypto.subtle.importKey("raw",new TextEncoder().encode(password),"PBKDF2",false,["deriveKey"])
return crypto.subtle.deriveKey({name:"PBKDF2",salt,iterations:600000,hash:"SHA-256"},raw,{name:"AES-GCM",length:256},false,["encrypt","decrypt"])}
export async function backup(rows:Row[],password:string){
const data=JSON.stringify(rows)
if(!password)return download(data,"backup.json")
const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12))
const bytes=await crypto.subtle.encrypt({name:"AES-GCM",iv},await key(password,salt),new TextEncoder().encode(data))
download(new Blob([salt,iv,bytes]),"backup.enc")}
export async function restore(f:File,password:string){
let data:unknown
if(f.name.endsWith(".enc")){const bytes=new Uint8Array(await f.arrayBuffer())
data=JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:"AES-GCM",iv:bytes.slice(16,28)},await key(password,bytes.slice(0,16)),bytes.slice(28))))}
else if(f.name.endsWith(".csv")){
const parsed=Papa.parse<{Record:string}>(await f.text(),{header:true,skipEmptyLines:true})
data=parsed.data.map(x=>JSON.parse(x.Record))}
else data=JSON.parse(await f.text())
return z.array(schema).parse(data)}
export async function statement(mode:string,rows:Row[],people:Row[],running:Record<string,number>){
const headers=["Date","Person","Type","Description","Currency","Amount","Running","Method","Category","Record"]
const clean=(s:string)=>/^[\s=+@-]/.test(s)?"'"+s:s
const body=[...rows].reverse().map(t=>[t.date,people.find(p=>p.id===t.person)?.name||"",t.type!,t.name,t.currency,decimal(t.amount!),fmt(running[t.id],t.currency),t.method||"",t.category||"",JSON.stringify({...t,image:undefined})].map(clean))
if(mode==="CSV")return download(Papa.unparse([headers,...body]),"statement.csv")
if(mode==="Excel"){const Excel=await import("exceljs");const file=new Excel.Workbook(),sheet=file.addWorksheet("Statement");sheet.addRows([headers,...body]);sheet.columns.forEach(col=>col.width=24);sheet.getRow(1).font={bold:true};return download(await file.xlsx.writeBuffer(),"statement.xlsx")}
if(mode==="JSON")return download(JSON.stringify(rows),"transactions.json")
const {jsPDF}=await import("jspdf"),pdf=new jsPDF(),first=rows.at(-1)!,last=rows[0],single=rows.every(x=>x.person===first.person)
pdf.setFontSize(18);pdf.text("kitna-re.   |   Statement",14,19);pdf.setFontSize(10)
pdf.text(first.date.slice(0,10)+" to "+last.date.slice(0,10)+"   Generated "+new Date().toISOString().slice(0,10),14,29)
if(single)pdf.text("Opening "+decimal(running[first.id]-delta(first))+" "+first.currency+" ("+Math.sign(running[first.id]-delta(first))+")",14,36)
let y=48
for(const line of body){if(y>270){pdf.addPage();y=20}
pdf.text([line[0].slice(0,10),line[1].slice(0,18),line[2],line[4],line[5],"Bal.",line[6].replace("₹","INR ").replace("−","-")].join("   "),14,y,{maxWidth:180});y+=13}
if(single)pdf.text("Closing "+fmt(running[last.id],last.currency).replace("₹","INR ").replace("−","-"),14,y)
pdf.save("kitna-re-statement.pdf")}
