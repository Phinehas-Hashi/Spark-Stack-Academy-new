import "server-only";
import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
const BUCKET="spark-verification-evidence";
const MAX_BYTES=4*1024*1024;
const MIME_TYPES=new Set(["application/pdf","image/jpeg","image/png"]);
const DOC_TYPES=new Set(["identity_document","institution_registration","teaching_credential","enrolment_evidence","authorisation_document","supporting_document"]);
export function detectVerificationMime(bytes:Buffer):string|null{
 if(bytes.subarray(0,5).toString("ascii")==="%PDF-")return "application/pdf";
 if(bytes[0]===0xff&&bytes[1]===0xd8&&bytes[2]===0xff)return "image/jpeg";
 if(bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])))return "image/png";
 return null;
}
function safeFilename(value:string){return value.replace(/[^a-zA-Z0-9._-]/g,"_").slice(0,180)||"evidence";}
export async function storeVerificationEvidence(db:SupabaseClient,applicationId:string,file:File,documentType:string){
 if(!DOC_TYPES.has(documentType)||!(file instanceof File)||file.size<1||file.size>MAX_BYTES||!MIME_TYPES.has(file.type))
  throw new Error("Use a PDF, JPEG or PNG document up to 4 MB.");
 const bytes=Buffer.from(await file.arrayBuffer());
 const mime=detectVerificationMime(bytes);
 if(!mime||mime!==file.type)throw new Error("The document content does not match its declared file type.");
 const ext=mime==="application/pdf"?"pdf":mime==="image/jpeg"?"jpg":"png";
 const path=`${applicationId}/${randomUUID()}.${ext}`;
 const {error:uploadError}=await db.storage.from(BUCKET).upload(path,bytes,{contentType:mime,upsert:false});
 if(uploadError)throw new Error("The verification document could not be stored securely.");
 const {data,error}=await db.from("verification_evidence").insert({
  application_id:applicationId,storage_path:path,document_type:documentType,
  original_filename:safeFilename(file.name),mime_type:mime,size_bytes:bytes.byteLength,
  upload_status:"uploaded",uploaded_at:new Date().toISOString(),
 }).select("id,application_id,document_type,original_filename,mime_type,size_bytes,upload_status,uploaded_at,created_at").single();
 if(error||!data){await db.storage.from(BUCKET).remove([path]);throw new Error("The verification document record could not be saved.");}
 return data;
}
