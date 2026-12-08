import {createHmac,timingSafeEqual} from "node:crypto";
import {createClient} from "@supabase/supabase-js";
export const runtime="nodejs";
type Item={product_id?:string|null;product_name:string;quantity:number;unit_price:number;line_total:number};
type Payload={source_order_id:string;order_code:string;customer_name:string;customer_phone?:string|null;event_id?:string|null;event_name?:string|null;order_created_at?:string|null;completed_at:string;completed_by?:string|null;payment_status:"PAID";order_status:"COMPLETED";total_items:number;subtotal:number;total_amount:number;items:Item[]};
export async function POST(req:Request){
 const secret=process.env.RECEIPT_INGEST_SECRET,url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.SUPABASE_SECRET_KEY;
 if(!secret||!url||!key)return Response.json({error:"Server belum dikonfigurasi"},{status:500});
 const raw=await req.text(),ts=req.headers.get("x-sruputt-timestamp")||"",sig=req.headers.get("x-sruputt-signature")||"",n=Number(ts);
 if(!Number.isInteger(n)||Math.abs(Date.now()/1000-n)>300)return Response.json({error:"Timestamp invalid/expired"},{status:401});
 const expected=createHmac("sha256",secret).update(`${ts}.${raw}`).digest();let actual:Buffer;
 try{actual=Buffer.from(sig,"hex")}catch{return Response.json({error:"Signature invalid"},{status:401})}
 if(actual.length!==expected.length||!timingSafeEqual(actual,expected))return Response.json({error:"Signature invalid"},{status:401});
 let p:Payload;try{p=JSON.parse(raw)}catch{return Response.json({error:"JSON invalid"},{status:400})}
 if(!p.source_order_id||!p.order_code||!p.customer_name||p.order_status!=="COMPLETED"||p.payment_status!=="PAID"||!Array.isArray(p.items)||!p.items.length||p.items.some(i=>!i.product_name||!Number.isFinite(i.quantity)||i.quantity<=0||!Number.isFinite(i.unit_price)||!Number.isFinite(i.line_total)))return Response.json({error:"Payload invalid"},{status:400});
 const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
 const {data:old}=await db.from("receipts").select("id").eq("source_order_id",p.source_order_id).maybeSingle();if(old)return Response.json({ok:true,duplicate:true,receipt_id:old.id});
 const {data:r,error}=await db.from("receipts").insert({source_order_id:p.source_order_id,order_code:p.order_code,customer_name:p.customer_name,customer_phone:p.customer_phone??null,event_id:p.event_id??null,event_name:p.event_name??null,order_created_at:p.order_created_at??null,completed_at:p.completed_at,completed_by:p.completed_by??null,payment_status:p.payment_status,order_status:p.order_status,total_items:p.total_items,subtotal:p.subtotal,total_amount:p.total_amount}).select("id").single();
 if(error||!r){if(error?.code==="23505"){const {data:d}=await db.from("receipts").select("id").eq("source_order_id",p.source_order_id).maybeSingle();if(d)return Response.json({ok:true,duplicate:true,receipt_id:d.id})}return Response.json({error:"Gagal menyimpan receipt"},{status:500})}
 const {error:itemError}=await db.from("receipt_items").insert(p.items.map(i=>({receipt_id:r.id,product_id:i.product_id??null,product_name:i.product_name,quantity:i.quantity,unit_price:i.unit_price,line_total:i.line_total})));
 if(itemError){await db.from("receipts").delete().eq("id",r.id);return Response.json({error:"Gagal menyimpan item; retry diperlukan"},{status:500})}
 await db.from("sync_logs").insert({source_order_id:p.source_order_id,event_type:"ORDER_COMPLETED",status:"SUCCESS",attempts:1,synced_at:new Date().toISOString()});
 return Response.json({ok:true,receipt_id:r.id});
}
