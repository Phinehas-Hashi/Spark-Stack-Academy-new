import { createClient } from "@supabase/supabase-js";

let browserClient: ReturnType<typeof createClient> | null = null;

function getUploadClient() {
  if (browserClient) return browserClient;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !publishableKey) throw new Error("Public Supabase upload configuration is incomplete.");
  browserClient = createClient(url, publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return browserClient;
}

/** Uploads directly to the private bucket using a one-use token issued by the server. */
export async function uploadSparkVerificationEvidence(
  upload: { path: string; token: string },
  file: File,
) {
  const { error } = await getUploadClient()
    .storage.from("spark-verification-evidence")
    .uploadToSignedUrl(upload.path, upload.token, file, {
      contentType: file.type,
      upsert: false,
    });
  if (error) throw new Error("A verification document could not be uploaded. Please retry.");
}
