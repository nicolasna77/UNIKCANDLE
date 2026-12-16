"use client";

import { upload } from "@vercel/blob/client";

/**
 * Envoie un fichier audio ou vidéo directement du navigateur vers Vercel Blob
 * (pas de limite de 4,5 Mo comme avec un envoi via une route API).
 */
export async function uploadMediaFile(
  file: Blob,
  kind: "audio" | "video",
  filename: string
): Promise<string> {
  const folder = kind === "audio" ? "audio" : "videos";
  const safeName = filename.replace(/[^a-zA-Z0-9._-]/g, "_") || `${kind}-${Date.now()}`;

  const blob = await upload(`${folder}/${safeName}`, file, {
    access: "public",
    handleUploadUrl: "/api/upload/client",
    contentType: file.type || undefined,
    multipart: file.size > 5 * 1024 * 1024,
  });

  return blob.url;
}
