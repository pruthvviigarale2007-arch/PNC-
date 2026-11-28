import { useEffect, useId, useRef } from "react";

interface YTPlayerInstance {
  destroy: () => void;
  getCurrentTime?: () => number;
  getDuration?: () => number;
}

interface YTGlobal {
  Player: new (
    elementId: string,
    options: {
      videoId?: string;
      playerVars?: Record<string, string | number>;
      events?: {
        onStateChange?: (event: { data: number }) => void;
      };
    }
  ) => YTPlayerInstance;
  PlayerState: {
    ENDED: number;
    PLAYING: number;
    PAUSED: number;
  };
}

let ytApiPromise: Promise<YTGlobal> | null = null;

function loadYouTubeIFrameAPI(): Promise<YTGlobal> {
  const win = window as unknown as {
    YT?: YTGlobal;
    onYouTubeIframeAPIReady?: () => void;
  };
  if (win.YT && win.YT.Player) {
    return Promise.resolve(win.YT);
  }
  if (ytApiPromise) return ytApiPromise;

  ytApiPromise = new Promise((resolve) => {
    const prevReady = win.onYouTubeIframeAPIReady;
    win.onYouTubeIframeAPIReady = () => {
      if (prevReady) prevReady();
      if (win.YT) resolve(win.YT);
    };

    if (!document.querySelector('script[src="https://www.youtube.com/iframe_api"]')) {
      const tag = document.createElement("script");
      tag.src = "https://www.youtube.com/iframe_api";
      tag.async = true;
      document.head.appendChild(tag);
    }
  });

  return ytApiPromise;
}

interface YouTubePlayerProps {
  videoId?: string;
  playlistId?: string;
  onProgress?: (percent: number) => void;
  onEnded?: () => void;
}

export function YouTubePlayer({
  videoId,
  playlistId,
  onProgress,
  onEnded,
}: YouTubePlayerProps) {
  const rawId = useId();
  const containerId = `yt-player-${rawId.replace(/:/g, "")}`;
  const playerRef = useRef<YTPlayerInstance | null>(null);
  const progressTimerRef = useRef<number | null>(null);
  const onProgressRef = useRef(onProgress);
  const onEndedRef = useRef(onEnded);

  onProgressRef.current = onProgress;
  onEndedRef.current = onEnded;

  useEffect(() => {
    if (!videoId && !playlistId) return;
    let cancelled = false;

    loadYouTubeIFrameAPI().then((YT) => {
      if (cancelled) return;
      if (playerRef.current) {
        playerRef.current.destroy();
        playerRef.current = null;
      }

      const playerVars: Record<string, string | number> = {
        rel: 0,
        modestbranding: 1,
      };
      if (playlistId && !videoId) {
        playerVars.listType = "playlist";
        playerVars.list = playlistId;
      }

      playerRef.current = new YT.Player(containerId, {
        videoId: videoId || undefined,
        playerVars,
        events: {
          onStateChange: (event) => {
            if (progressTimerRef.current) {
              window.clearInterval(progressTimerRef.current);
              progressTimerRef.current = null;
            }

            if (event.data === YT.PlayerState.PLAYING) {
              progressTimerRef.current = window.setInterval(() => {
                const p = playerRef.current;
                if (!p?.getCurrentTime || !p?.getDuration) return;
                const dur = p.getDuration();
                const cur = p.getCurrentTime();
                if (dur > 0) {
                  const pct = Math.min(100, Math.round((cur / dur) * 100));
                  onProgressRef.current?.(pct);
                }
              }, 5000);
            }

            if (event.data === YT.PlayerState.ENDED) {
              onProgressRef.current?.(100);
              onEndedRef.current?.();
            }
          },
        },
      });
    });

    return () => {
      cancelled = true;
      if (progressTimerRef.current) {
        window.clearInterval(progressTimerRef.current);
        progressTimerRef.current = null;
      }
      if (playerRef.current) {
        playerRef.current.destroy();
        playerRef.current = null;
      }
    };
  }, [containerId, videoId, playlistId]);

  return (
    <div className="relative aspect-video w-full overflow-hidden rounded-md border border-border bg-black">
      <div id={containerId} className="h-full w-full" />
    </div>
  );
}
