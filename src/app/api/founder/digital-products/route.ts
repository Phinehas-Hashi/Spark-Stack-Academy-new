import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { requireAcademyUser } from "@/lib/auth/require-user";
import { createSupabaseAdminClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const BUCKET = "ssa-digital-products";
const MAX_FILE_BYTES = 25 * 1024 * 1024;
const MIME_TYPES = new Set([
  "application/pdf",
  "application/epub+zip",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
]);
const CATEGORIES = new Set(["workbook","study_guide","template","revision_material","educational_resource","other"]);
type ProductStatus = "draft" | "published" | "archived";

function slugify(value: string) {
  return value.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 110);
}
function safeFileName(value: string) {
  return value.replace(/[^a-zA-Z0-9._ -]/g, "").trim().slice(0, 160) || "download";
}
function errorResponse(error: unknown) {
  const message = error instanceof Error ? error.message : "";
  const status = message === "UNAUTHENTICATED" ? 401 : message === "FORBIDDEN" ? 403 : 500;
  return NextResponse.json({ error: status === 401 ? "Sign in with the Founder account." : status === 403 ? "Founder authorization is required." : "Digital product service is temporarily unavailable." }, { status });
}
async function requireFounder() {
  return requireAcademyUser(["founder"]);
}
async function audit(db: ReturnType<typeof createSupabaseAdminClient>, actor: string, action: string, id: string, metadata: Record<string, unknown>) {
  const { error } = await db.from("audit_logs").insert({
    actor_profile_id: actor, action, resource_type: "digital_product", resource_id: id, metadata,
  });
  if (error) throw error;
}

export async function GET(request: Request) {
  try {
    const { profile } = await requireFounder();
    const db = createSupabaseAdminClient();
    const id = new URL(request.url).searchParams.get("download");
    if (id) {
      const { data: product, error } = await db.from("digital_products").select("id,storage_path,file_name").eq("id", id).maybeSingle();
      if (error || !product) return NextResponse.json({ error: "Product file not found." }, { status: 404 });
      const { data, error: signError } = await db.storage.from(BUCKET).createSignedUrl(product.storage_path, 120);
      if (signError || !data?.signedUrl) return NextResponse.json({ error: "A secure preview link could not be created." }, { status: 503 });
      return NextResponse.json({ url: data.signedUrl, fileName: product.file_name, expiresIn: 120 });
    }
    const { data, error } = await db.from("digital_products")
      .select("id,title,slug,description,category,price_kes,currency,file_name,file_mime_type,file_size_bytes,status,published_at,created_at,updated_at")
      .order("created_at", { ascending: false }).limit(250);
    if (error) throw error;
    return NextResponse.json({ products: data ?? [], actor: profile.id });
  } catch (error) { return errorResponse(error); }
}

export async function POST(request: Request) {
  let uploadedPath = "";
  let createdProductId = "";
  try {
    const { profile } = await requireFounder();
    const form = await request.formData();
    const title = String(form.get("title") ?? "").trim();
    const description = String(form.get("description") ?? "").trim();
    const category = String(form.get("category") ?? "");
    const priceKes = Number(form.get("priceKes"));
    const file = form.get("file");
    if (title.length < 3 || title.length > 140 || description.length < 10 || description.length > 5000 ||
        !CATEGORIES.has(category) || !Number.isSafeInteger(priceKes) || priceKes < 0 ||
        !(file instanceof File) || file.size < 1 || file.size > MAX_FILE_BYTES || !MIME_TYPES.has(file.type)) {
      return NextResponse.json({ error: "Check the product details. Use an approved document file no larger than 25 MB and a whole-number KSh price." }, { status: 400 });
    }
    const db = createSupabaseAdminClient();
    const id = randomUUID();
    const fileName = safeFileName(file.name);
    const extension = fileName.includes(".") ? fileName.split(".").pop()?.toLowerCase() : "";
    const expectedExtension: Record<string,string> = {
      "application/pdf":"pdf", "application/epub+zip":"epub",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document":"docx",
      "application/vnd.openxmlformats-officedocument.presentationml.presentation":"pptx",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet":"xlsx",
    };
    if (!extension || extension !== expectedExtension[file.type]) {
      return NextResponse.json({ error: "The file extension does not match its document type." }, { status: 400 });
    }
    const path = `${id}/${randomUUID()}.${extension}`;
    const bytes = Buffer.from(await file.arrayBuffer());
    const { error: uploadError } = await db.storage.from(BUCKET).upload(path, bytes, {
      contentType: file.type, cacheControl: "0", upsert: false,
    });
    if (uploadError) throw uploadError;
    uploadedPath = path;
    const slugBase = slugify(title) || "digital-resource";
    const slug = `${slugBase}-${id.slice(0,8)}`;
    const { data: product, error: insertError } = await db.from("digital_products").insert({
      id, title, slug, description, category, price_kes: priceKes, currency: "KES",
      storage_path: path, file_name: fileName, file_mime_type: file.type,
      file_size_bytes: file.size, status: "draft", created_by: profile.id, updated_by: profile.id,
    }).select("id,title,slug,status,price_kes,created_at").single();
    if (insertError || !product) throw insertError ?? new Error("PRODUCT_CREATE_FAILED");
    createdProductId = id;
    await audit(db, profile.id, "digital_product_created", id, { title, category, priceKes, fileName });
    return NextResponse.json({ success: true, product, message: "Digital product saved as a private draft." }, { status: 201 });
  } catch (error) {
    const cleanupDb = createSupabaseAdminClient();
    if (createdProductId) {
      try { await cleanupDb.from("digital_products").delete().eq("id", createdProductId); } catch { /* best-effort database rollback */ }
    }
    if (uploadedPath) {
      try { await cleanupDb.storage.from(BUCKET).remove([uploadedPath]); } catch { /* best-effort orphan cleanup */ }
    }
    return errorResponse(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const { profile } = await requireFounder();
    const body = await request.json() as { id?: string; action?: string };
    const id = String(body.id ?? "");
    const action = String(body.action ?? "");
    if (!/^[0-9a-f-]{36}$/i.test(id) || !["publish","unpublish","archive"].includes(action)) {
      return NextResponse.json({ error: "Invalid product action." }, { status: 400 });
    }
    const db = createSupabaseAdminClient();
    const { data: current, error: readError } = await db.from("digital_products")
      .select("id,title,status,storage_path,published_at").eq("id", id).maybeSingle();
    if (readError || !current) return NextResponse.json({ error: "Digital product not found." }, { status: 404 });
    const update: Record<string, unknown> = { updated_by: profile.id, updated_at: new Date().toISOString() };
    if (action === "publish") {
      if (!current.storage_path) return NextResponse.json({ error: "Upload a product file before publishing." }, { status: 409 });
      update.status = "published";
      update.published_at = new Date().toISOString();
    } else if (action === "unpublish") {
      update.status = "draft";
      update.published_at = null;
    } else {
      update.status = "archived";
    }
    const { error } = await db.from("digital_products").update(update).eq("id", id);
    if (error) throw error;
    const auditAction = action === "publish" ? "digital_product_published" : action === "unpublish" ? "digital_product_unpublished" : "digital_product_archived";
    await audit(db, profile.id, auditAction, id, { title: current.title, previousStatus: current.status });
    return NextResponse.json({ success: true, message: action === "publish" ? "Product published." : action === "archive" ? "Product archived." : "Product returned to drafts." });
  } catch (error) { return errorResponse(error); }
}
