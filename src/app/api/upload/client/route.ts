import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { NextResponse } from "next/server";
import { MAX_AUDIO_SIZE, MAX_VIDEO_SIZE } from "@/lib/upload-validation";
import { checkOrigin, checkRateLimit, getClientIp } from "@/lib/upload-security";

/**
 * Upload direct navigateur → Vercel Blob.
 * Contourne la limite de 4,5 Mo des Vercel Functions : cette route ne fait que
 * délivrer un jeton signé, le fichier ne transite jamais par le serveur.
 */
const AUDIO_TYPES = [
  "audio/mpeg",
  "audio/mp3",
  "audio/wav",
  "audio/x-wav",
  "audio/wave",
  "audio/ogg",
  "audio/webm",
  "audio/mp4",
  "audio/m4a",
  "audio/x-m4a",
  "audio/aac",
];
const VIDEO_TYPES = ["video/mp4", "video/webm", "video/quicktime", "video/x-msvideo", "video/mpeg"];

export async function POST(request: Request) {
  let body: HandleUploadBody;
  try {
    body = (await request.json()) as HandleUploadBody;
  } catch {
    return NextResponse.json({ error: "Requête invalide" }, { status: 400 });
  }

  // Les contrôles ne s'appliquent qu'à la demande de jeton venant du navigateur
  // (le callback "upload-completed" vient de Vercel, sans origine).
  if (body.type === "blob.generate-client-token") {
    if (!checkOrigin(request)) {
      return NextResponse.json({ error: "Origine non autorisée" }, { status: 403 });
    }
    const rate = checkRateLimit(getClientIp(request));
    if (!rate.allowed) {
      return NextResponse.json(
        { error: "Trop de tentatives. Réessayez dans une heure." },
        { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds) } }
      );
    }
  }

  try {
    const result = await handleUpload({
      body,
      request,
      onBeforeGenerateToken: async (pathname) => {
        if (pathname.startsWith("audio/")) {
          return {
            allowedContentTypes: AUDIO_TYPES,
            maximumSizeInBytes: MAX_AUDIO_SIZE,
            addRandomSuffix: true,
          };
        }
        if (pathname.startsWith("videos/")) {
          return {
            allowedContentTypes: VIDEO_TYPES,
            maximumSizeInBytes: MAX_VIDEO_SIZE,
            addRandomSuffix: true,
          };
        }
        throw new Error("Destination non autorisée");
      },
    });
    return NextResponse.json(result);
  } catch (error) {
    console.error("Erreur upload client:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Erreur lors de l'upload" },
      { status: 400 }
    );
  }
}
