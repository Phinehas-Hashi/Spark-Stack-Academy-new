import "server-only";
import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";

const BUCKET = "spark-verification-evidence";
const MAX_FILE_BYTES = 8 * 1024 * 1024;
const MIME_TYPES = new Set(["application/pdf", "image/jpeg", "image/png"]);
const DOCUMENT_TYPES = new Set([
  "identity_document","institution_registration","teaching_credential",
  "enrolment_evidence","authorisation_document","supporting_document",
]);

export type EvidenceUploadRequest = {
  documentType: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
};

function safeFilename(value: string) {
  return value.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 180) || "evidence";
}

export async function createVerificationUploadLinks(
  db: SupabaseClient,
  applicationId: string,
  files: EvidenceUploadRequest[],
) {
  if (files.length < 1 || files.length > 3) throw new Error("Provide between one and three evidence documents.");

  const createdPaths: string[] = [];
  const rows: Array<Record<string, string | number>> = [];
  const links: Array<{ evidenceId: string; signedUrl: string; token: string; path: string; mimeType: string }> = [];

  try {
    for (const file of files) {
      if (!DOCUMENT_TYPES.has(file.documentType) || !MIME_TYPES.has(file.mimeType)
        || !Number.isInteger(file.sizeBytes) || file.sizeBytes < 1 || file.sizeBytes > MAX_FILE_BYTES
        || !file.fileName || file.fileName.length > 180) {
        throw new Error("One or more evidence details are invalid. Use PDF, JPEG or PNG files up to 8 MB.");
      }

      const extension = file.mimeType === "application/pdf" ? "pdf" : file.mimeType === "image/jpeg" ? "jpg" : "png";
      const path = `${applicationId}/${randomUUID()}.${extension}`;
      const { data, error } = await db.storage.from(BUCKET).createSignedUploadUrl(path, { upsert: false });
      if (error || !data?.signedUrl || !data.token) throw new Error("A secure upload link could not be created.");

      createdPaths.push(path);
      rows.push({
        application_id: applicationId,
        storage_path: path,
        document_type: file.documentType,
        original_filename: safeFilename(file.fileName),
        mime_type: file.mimeType,
        size_bytes: file.sizeBytes,
      });
      links.push({ evidenceId: "", signedUrl: data.signedUrl, token: data.token, path, mimeType: file.mimeType });
    }

    const { data: evidence, error: insertError } = await db.from("verification_evidence")
      .insert(rows).select("id,storage_path");
    if (insertError || !evidence || evidence.length !== links.length) throw new Error("Evidence upload records could not be created.");

    for (let index = 0; index < links.length; index += 1) {
      links[index].evidenceId = evidence[index].id;
    }
    return links;
  } catch (error) {
    if (createdPaths.length) await db.storage.from(BUCKET).remove(createdPaths);
    throw error;
  }
}
