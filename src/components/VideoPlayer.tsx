"use client";

import { useRef, useState, useEffect } from "react";
import { Play, Pause, Volume2, VolumeX, Maximize2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { cn } from "@/lib/utils";

interface VideoPlayerProps {
  videoUrl: string;
  autoPlay?: boolean;
  loop?: boolean;
  className?: string;
}

export function VideoPlayer({
  videoUrl,
  autoPlay = false,
  loop = false,
  className,
}: VideoPlayerProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [progress, setProgress] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(1);
  const [autoMuted, setAutoMuted] = useState(false);

  // Lecture automatique : on tente avec le son, sinon on retombe en muet
  // (politique autoplay des navigateurs) et on réactive le son au premier geste.
  useEffect(() => {
    if (!autoPlay) return;
    const video = videoRef.current;
    if (!video) return;

    let cleanupGesture: (() => void) | undefined;

    video.muted = false;
    video.play().catch(() => {
      video.muted = true;
      setIsMuted(true);
      setAutoMuted(true);
      video.play().catch(() => {});

      const unmute = () => {
        video.muted = false;
        setIsMuted(false);
        setAutoMuted(false);
        if (video.paused) video.play().catch(() => {});
        cleanupGesture?.();
      };
      const events = ["pointerdown", "touchend", "keydown"] as const;
      events.forEach((e) => document.addEventListener(e, unmute, { once: true }));
      cleanupGesture = () =>
        events.forEach((e) => document.removeEventListener(e, unmute));
    });

    return () => cleanupGesture?.();
  }, [autoPlay, videoUrl]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    const onTimeUpdate = () => {
      if (video.duration) {
        setProgress((video.currentTime / video.duration) * 100);
      }
    };
    const onLoadedMetadata = () => setDuration(video.duration);
    const onEnded = () => setIsPlaying(false);
    const onPlay = () => setIsPlaying(true);
    const onPause = () => setIsPlaying(false);

    video.addEventListener("timeupdate", onTimeUpdate);
    video.addEventListener("loadedmetadata", onLoadedMetadata);
    video.addEventListener("ended", onEnded);
    video.addEventListener("play", onPlay);
    video.addEventListener("pause", onPause);

    return () => {
      video.removeEventListener("timeupdate", onTimeUpdate);
      video.removeEventListener("loadedmetadata", onLoadedMetadata);
      video.removeEventListener("ended", onEnded);
      video.removeEventListener("play", onPlay);
      video.removeEventListener("pause", onPause);
    };
  }, []);

  const togglePlay = () => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) {
      video.play();
    } else {
      video.pause();
    }
  };

  const toggleMute = () => {
    const video = videoRef.current;
    if (!video) return;
    video.muted = !video.muted;
    setIsMuted(video.muted);
  };

  const handleSeek = (value: number[]) => {
    const video = videoRef.current;
    if (!video || !video.duration) return;
    video.currentTime = (value[0] / 100) * video.duration;
  };

  const handleVolume = (value: number[]) => {
    const video = videoRef.current;
    if (!video) return;
    const v = value[0] / 100;
    video.volume = v;
    setVolume(v);
    setIsMuted(v === 0);
  };

  const handleFullscreen = () => {
    videoRef.current?.requestFullscreen();
  };

  const formatTime = (s: number) => {
    const m = Math.floor(s / 60);
    const sec = Math.floor(s % 60);
    return `${m}:${sec.toString().padStart(2, "0")}`;
  };

  return (
    <div className={cn("group relative rounded-xl overflow-hidden bg-black", className)}>
      <video
        ref={videoRef}
        src={videoUrl}
        loop={loop}
        playsInline
        className="w-full aspect-video object-contain"
      />

      {/* Overlay controls */}
      <div className="absolute inset-0 flex flex-col justify-end bg-gradient-to-t from-black/70 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-200">
        {/* Progress bar */}
        <div className="px-3 pb-1">
          <Slider
            value={[progress]}
            onValueChange={handleSeek}
            max={100}
            step={0.1}
            className="cursor-pointer"
          />
        </div>

        {/* Controls row */}
        <div className="flex items-center gap-2 px-3 pb-3">
          <Button
            size="icon"
            variant="ghost"
            className="h-8 w-8 text-white hover:bg-white/20"
            onClick={togglePlay}
          >
            {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
          </Button>

          <span className="text-white text-xs font-mono tabular-nums">
            {formatTime((progress / 100) * duration)} / {formatTime(duration)}
          </span>

          <div className="flex items-center gap-1 ml-auto">
            <Button
              size="icon"
              variant="ghost"
              className="h-8 w-8 text-white hover:bg-white/20"
              onClick={toggleMute}
            >
              {isMuted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </Button>
            <div className="w-20">
              <Slider
                value={[isMuted ? 0 : volume * 100]}
                onValueChange={handleVolume}
                max={100}
                step={1}
                className="cursor-pointer"
              />
            </div>
            <Button
              size="icon"
              variant="ghost"
              className="h-8 w-8 text-white hover:bg-white/20"
              onClick={handleFullscreen}
            >
              <Maximize2 className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </div>

      {/* Son coupé par le navigateur : invitation à l'activer */}
      {autoMuted && isPlaying && (
        <button
          onClick={() => {
            const video = videoRef.current;
            if (!video) return;
            video.muted = false;
            setIsMuted(false);
            setAutoMuted(false);
          }}
          className="absolute top-3 left-3 flex items-center gap-2 bg-black/70 backdrop-blur-sm text-white text-xs font-medium px-3 py-2 rounded-full shadow-lg animate-pulse"
        >
          <VolumeX className="h-4 w-4" />
          Touchez pour activer le son
        </button>
      )}

      {/* Center play button when paused */}
      {!isPlaying && (
        <button
          onClick={togglePlay}
          className="absolute inset-0 flex items-center justify-center"
          aria-label="Lancer la vidéo"
        >
          <div className="bg-white/20 backdrop-blur-sm rounded-full p-4 hover:bg-white/30 transition-colors">
            <Play className="h-8 w-8 text-white fill-white" />
          </div>
        </button>
      )}
    </div>
  );
}
