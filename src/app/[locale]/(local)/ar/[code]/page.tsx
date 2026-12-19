"use client";

import { useParams } from "next/navigation";
import dynamic from "next/dynamic";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import Loading from "@/components/loading";
import { Card } from "@/components/ui/card";
import { Video, AlertCircle, Mic, Play, Pause, MessageCircle, Volume2, RotateCcw } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import Image from "next/image";

const VideoPlayer = dynamic(
  () => import("@/components/VideoPlayer").then((mod) => ({ default: mod.VideoPlayer })),
  {
    ssr: false,
    loading: () => (
      <div className="flex items-center gap-2 text-muted-foreground">
        <Video className="w-4 h-4 animate-pulse" />
        <span>Chargement du lecteur vidéo…</span>
      </div>
    ),
  }
);

/** Devine le vrai format d'un fichier audio à partir de ses premiers octets. */
function sniffAudioType(bytes: Uint8Array): string | null {
  const ascii = (start: number, end: number) =>
    String.fromCharCode(...bytes.subarray(start, end));
  if (bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3)
    return "audio/webm";
  if (ascii(0, 4) === "RIFF") return "audio/wav";
  if (ascii(4, 8) === "ftyp") return "audio/mp4";
  if (ascii(0, 4) === "OggS") return "audio/ogg";
  if (ascii(0, 3) === "ID3" || (bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0))
    return "audio/mpeg";
  return null;
}

/**
 * Télécharge tout le fichier avant la lecture.
 * Les anciens enregistrements sont des WebM sans index, servis comme "audio/wav" :
 * lus en streaming, ils se coupent par moments. Une fois en mémoire avec le bon
 * type, la lecture est continue.
 */
function useLocalAudio(src: string) {
  const [localSrc, setLocalSrc] = useState<string | null>(null);

  useEffect(() => {
    let objectUrl: string | null = null;
    let cancelled = false;
    setLocalSrc(null);

    (async () => {
      try {
        const res = await fetch(src);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const buffer = await res.arrayBuffer();
        const type =
          sniffAudioType(new Uint8Array(buffer, 0, Math.min(12, buffer.byteLength))) ??
          res.headers.get("content-type") ??
          "audio/mpeg";
        objectUrl = URL.createObjectURL(new Blob([buffer], { type }));
        if (!cancelled) setLocalSrc(objectUrl);
      } catch (err) {
        console.error("Préchargement audio impossible, lecture en streaming:", err);
        if (!cancelled) setLocalSrc(src);
      }
    })();

    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [src]);

  return localSrc;
}

function AudioPlayer({ src, autoPlay = false }: { src: string; autoPlay?: boolean }) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const localSrc = useLocalAudio(src);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [waitingGesture, setWaitingGesture] = useState(false);
  const fixingDuration = useRef(false);
  const resumeAfterFix = useRef(false);

  // Les WebM enregistrés par le navigateur n'indiquent pas leur durée (Infinity).
  // Astuce : on saute très loin pour forcer le calcul, puis on revient au début.
  const handleLoadedMetadata = () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (Number.isFinite(audio.duration)) {
      setDuration(audio.duration);
      return;
    }
    fixingDuration.current = true;
    resumeAfterFix.current = !audio.paused;
    audio.currentTime = 1e101;
  };

  const handleDurationChange = () => {
    const audio = audioRef.current;
    if (!audio || !Number.isFinite(audio.duration)) return;
    setDuration(audio.duration);
    if (fixingDuration.current) {
      fixingDuration.current = false;
      audio.currentTime = 0;
      setCurrentTime(0);
      if (resumeAfterFix.current) audio.play().catch(() => {});
    }
  };

  // Lecture automatique à l'ouverture. Si le navigateur la bloque,
  // on lance la lecture au premier toucher de l'écran.
  useEffect(() => {
    if (!autoPlay || !localSrc) return;
    const audio = audioRef.current;
    if (!audio) return;

    let cleanupGesture: (() => void) | undefined;

    audio.play().catch(() => {
      setWaitingGesture(true);
      const start = (e: Event) => {
        cleanupGesture?.();
        setWaitingGesture(false);
        // Si le geste vise le bouton play, on le laisse gérer la lecture
        if ((e.target as Element | null)?.closest?.("[data-audio-toggle]")) return;
        audio.play().catch(() => {});
      };
      const events = ["pointerdown", "touchend", "keydown"] as const;
      events.forEach((e) => document.addEventListener(e, start, { once: true }));
      cleanupGesture = () =>
        events.forEach((e) => document.removeEventListener(e, start));
    });

    return () => cleanupGesture?.();
  }, [autoPlay, localSrc]);

  const togglePlay = () => {
    const audio = audioRef.current;
    if (!audio || !localSrc) return;
    if (isPlaying) {
      audio.pause();
    } else {
      audio.play().catch(() => {});
    }
  };

  const restart = () => {
    const audio = audioRef.current;
    if (!audio || !localSrc) return;
    audio.currentTime = 0;
    audio.play().catch(() => {});
  };

  const formatTime = (s: number) => {
    const m = Math.floor(s / 60);
    const sec = Math.floor(s % 60);
    return `${m}:${sec.toString().padStart(2, "0")}`;
  };

  return (
    <div className="flex flex-col items-center gap-5 py-2">
      <audio
        ref={audioRef}
        src={localSrc ?? undefined}
        onPlay={() => setIsPlaying(true)}
        onPause={() => !fixingDuration.current && setIsPlaying(false)}
        onEnded={() => !fixingDuration.current && setIsPlaying(false)}
        onTimeUpdate={() => {
          if (fixingDuration.current) return;
          setCurrentTime(audioRef.current?.currentTime ?? 0);
        }}
        onLoadedMetadata={handleLoadedMetadata}
        onDurationChange={handleDurationChange}
        preload="auto"
        playsInline
      />

      {!localSrc && (
        <p className="text-sm text-muted-foreground animate-pulse">
          Chargement du message…
        </p>
      )}

      {/* Bouton play/pause principal */}
      <button
        data-audio-toggle
        onClick={togglePlay}
        className={`flex items-center justify-center w-20 h-20 rounded-full bg-primary text-primary-foreground shadow-lg hover:bg-primary/90 active:scale-95 transition-transform ${waitingGesture ? "animate-pulse" : ""}`}
        aria-label={isPlaying ? "Pause" : "Lecture"}
      >
        {isPlaying ? (
          <Pause className="w-9 h-9" />
        ) : (
          <Play className="w-9 h-9 ml-1" />
        )}
      </button>

      {waitingGesture && (
        <p className="text-sm text-muted-foreground">
          Touchez l&apos;écran pour écouter votre message
        </p>
      )}

      {/* Barre de progression */}
      <div className="w-full space-y-1">
        <Slider
          value={[currentTime]}
          max={duration || 1}
          step={0.1}
          onValueChange={([val]) => {
            if (audioRef.current) audioRef.current.currentTime = val;
            setCurrentTime(val);
          }}
          className="w-full"
        />
        <div className="flex justify-between text-xs text-muted-foreground">
          <span>{formatTime(currentTime)}</span>
          <span>{formatTime(duration)}</span>
        </div>
      </div>

      {/* Bouton recommencer */}
      <Button variant="ghost" size="sm" onClick={restart} className="gap-2">
        <RotateCcw className="w-4 h-4" />
        Recommencer
      </Button>
    </div>
  );
}

interface QRData {
  product: {
    name: string;
    description: string;
    category: { icon: string };
    images: { id: string; url: string }[];
  };
  scent: { name: string; description: string; color: string | null } | null;
  videoUrl: string | null;
  audioUrl: string | null;
  animationId: string;
}

export default function ARPage() {
  const { code } = useParams();

  const { data, isLoading, error } = useQuery<QRData>({
    queryKey: ["qr", code],
    queryFn: async () => {
      const response = await fetch(`/api/qr?code=${code}`);
      if (!response.ok) throw new Error("QR code non trouvé");
      return response.json();
    },
  });

  if (isLoading) return <Loading />;

  if (error || !data) {
    return (
      <Card className="flex items-center justify-center min-h-screen">
        <div className="text-center">
          <h1 className="text-2xl font-bold text-destructive mb-4">
            {error instanceof Error ? error.message : "Données non trouvées"}
          </h1>
          <p className="text-muted-foreground">
            Veuillez scanner un QR code valide ou réessayer plus tard.
          </p>
        </div>
      </Card>
    );
  }

  const hasMedia = data.videoUrl || data.audioUrl;

  return (
    <div className="relative min-h-screen flex items-center justify-center">
      {/* Fond animé */}
      <div
        aria-hidden="true"
        className="absolute inset-x-0 -top-40 -z-10 transform-gpu overflow-hidden blur-3xl sm:-top-80"
      >
        <div
          style={{
            clipPath:
              "polygon(74.1% 44.1%, 100% 61.6%, 97.5% 26.9%, 85.5% 0.1%, 80.7% 2%, 72.5% 32.5%, 60.2% 62.4%, 52.4% 68.1%, 47.5% 58.3%, 45.2% 34.5%, 27.5% 76.7%, 0.1% 64.9%, 17.9% 100%, 27.6% 76.8%, 76.1% 97.7%, 74.1% 44.1%)",
          }}
          className="relative left-[calc(50%-11rem)] aspect-1155/678 w-[36.125rem] -translate-x-1/2 rotate-[30deg] bg-gradient-to-tr from-primary/30 to-secondary/30 opacity-30 sm:left-[calc(50%-30rem)] sm:w-[72.1875rem]"
        />
      </div>
      <div className="absolute inset-0 bg-grid-black/[0.02] -z-10" />

      {/* Contenu principal */}
      <div className="flex z-10 container mx-auto px-4 py-8">
        <div className="relative grid grid-cols-1 lg:grid-cols-2 gap-6 lg:gap-10 w-full items-center">
          {/* Image du produit */}
          <div className="relative flex flex-col items-center gap-4">
            <div className="relative w-full max-w-md">
              {data?.product.images?.[0]?.url ? (
                <div className="relative w-full aspect-square bg-card/30 backdrop-blur-sm rounded-3xl p-4 border border-border/50 shadow-2xl">
                  <div className="relative w-full h-full">
                    <Image
                      src={data.product.images[0].url}
                      alt={data.product.name}
                      fill
                      className="object-contain rounded-2xl"
                      priority
                    />
                  </div>
                </div>
              ) : (
                <div className="w-full aspect-square bg-card/30 backdrop-blur-sm border border-border/50 rounded-3xl flex items-center justify-center shadow-2xl">
                  <span className="text-muted-foreground text-sm">
                    Aucune image disponible
                  </span>
                </div>
              )}

              {/* Badge type de message */}
              <div className="absolute bottom-6 left-6 flex flex-col gap-2">
                {data.videoUrl && (
                  <div className="flex items-center gap-1.5 bg-black/60 backdrop-blur-sm text-white text-xs font-medium px-3 py-1.5 rounded-full shadow-lg">
                    <Video className="w-3.5 h-3.5" />
                    Message vidéo
                  </div>
                )}
                {data.audioUrl && (
                  <div className="flex items-center gap-1.5 bg-black/60 backdrop-blur-sm text-white text-xs font-medium px-3 py-1.5 rounded-full shadow-lg">
                    <Volume2 className="w-3.5 h-3.5" />
                    Message audio
                  </div>
                )}
                {!data.videoUrl && !data.audioUrl && (
                  <div className="flex items-center gap-1.5 bg-black/40 backdrop-blur-sm text-white/70 text-xs px-3 py-1.5 rounded-full">
                    <MessageCircle className="w-3.5 h-3.5" />
                    Pas de message
                  </div>
                )}
              </div>
            </div>

            {/* Nom du produit + parfum */}
            <div className="text-center space-y-2 max-w-md w-full">
              <h1 className="text-xl font-bold text-foreground">{data.product.name}</h1>
              {data.scent && (
                <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full border border-border/50 bg-card/50 backdrop-blur-sm">
                  {data.scent.color && (
                    <span
                      className="w-3 h-3 rounded-full flex-shrink-0"
                      style={{ backgroundColor: data.scent.color }}
                    />
                  )}
                  <span className="text-sm text-muted-foreground">{data.scent.name}</span>
                </div>
              )}
            </div>
          </div>

          {/* Message vidéo / audio / vide */}
          <div className="flex flex-col justify-center space-y-6">
            {data.videoUrl && (
              <div className="space-y-4 bg-card/50 backdrop-blur-sm rounded-2xl p-6 border border-border/50 shadow-lg">
                <div className="flex items-center gap-3 pb-2 border-b border-border/50">
                  <div className="p-2 rounded-full bg-primary/10">
                    <Video className="w-5 h-5 sm:w-6 sm:h-6 text-primary" />
                  </div>
                  <h3 className="text-lg sm:text-xl font-semibold text-foreground">
                    Message personnalisé
                  </h3>
                </div>

                <VideoPlayer
                  videoUrl={data.videoUrl}
                  autoPlay
                  loop={false}
                  className="w-full rounded-xl"
                />
              </div>
            )}

            {/* Message audio */}
            {data.audioUrl && (
              <div className="space-y-4 bg-card/50 backdrop-blur-sm rounded-2xl p-6 border border-border/50 shadow-lg">
                <div className="flex items-center gap-3 pb-2 border-b border-border/50">
                  <div className="p-2 rounded-full bg-primary/10">
                    <Mic className="w-5 h-5 sm:w-6 sm:h-6 text-primary" />
                  </div>
                  <h3 className="text-lg sm:text-xl font-semibold text-foreground">
                    Message audio
                  </h3>
                </div>
                <AudioPlayer src={data.audioUrl} autoPlay={!data.videoUrl} />
              </div>
            )}

            {/* Avertissement navigateur si nécessaire */}
            {hasMedia && (
              <div className="bg-yellow-500/10 border border-yellow-500/20 rounded-xl p-4">
                <div className="flex items-start gap-2.5">
                  <AlertCircle className="w-4 h-4 text-yellow-600 mt-0.5 flex-shrink-0" />
                  <p className="text-yellow-700 dark:text-yellow-300 text-xs sm:text-sm leading-relaxed">
                    <strong>Note :</strong> Si la lecture ne démarre pas, vérifiez que
                    votre navigateur autorise la lecture des médias.
                  </p>
                </div>
              </div>
            )}

            {/* Aucun message */}
            {!hasMedia && (
              <div className="bg-card/50 backdrop-blur-sm border border-border/50 rounded-2xl p-6 shadow-lg">
                <div className="flex items-center gap-4">
                  <div className="p-3 rounded-full bg-muted/50">
                    <MessageCircle className="w-5 h-5 sm:w-6 sm:h-6 text-muted-foreground" />
                  </div>
                  <div>
                    <h3 className="text-foreground font-semibold text-base sm:text-lg">
                      Aucun message enregistré
                    </h3>
                    <p className="text-muted-foreground text-xs sm:text-sm mt-1">
                      Ce produit n&apos;a pas de message personnalisé associé.
                    </p>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      <div
        aria-hidden="true"
        className="absolute inset-x-0 top-[calc(100%-13rem)] -z-10 transform-gpu overflow-hidden blur-3xl sm:top-[calc(100%-30rem)]"
      >
        <div
          style={{
            clipPath:
              "polygon(74.1% 44.1%, 100% 61.6%, 97.5% 26.9%, 85.5% 0.1%, 80.7% 2%, 72.5% 32.5%, 60.2% 62.4%, 52.4% 68.1%, 47.5% 58.3%, 45.2% 34.5%, 27.5% 76.7%, 0.1% 64.9%, 17.9% 100%, 27.6% 76.8%, 76.1% 97.7%, 74.1% 44.1%)",
          }}
          className="relative left-[calc(50%+3rem)] aspect-1155/678 w-[36.125rem] -translate-x-1/2 bg-linear-to-tr from-[#ff80b5] to-[#9089fc] opacity-30 sm:left-[calc(50%+36rem)] sm:w-[72.1875rem]"
        />
      </div>
    </div>
  );
}
