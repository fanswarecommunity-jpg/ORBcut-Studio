import { useCallback, useEffect, useRef, useState } from 'react';

export function usePlaybackEngine(duration: number, fps: number) {
  const [currentTime, setCurrentTime] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [loop, setLoop] = useState(false);

  const rafRef = useRef<number | null>(null);
  const lastFrameTimeRef = useRef<number>(0);
  const durationRef = useRef(duration);
  const loopRef = useRef(loop);

  durationRef.current = duration;
  loopRef.current = loop;

  const stop = useCallback(() => {
    setIsPlaying(false);
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  const seek = useCallback((nextTime: number) => {
    const maxDur = Math.max(0, durationRef.current);
    const clamped = Math.max(0, Math.min(maxDur, nextTime));
    setCurrentTime(clamped);
  }, []);

  const togglePlay = useCallback(() => {
    setIsPlaying((prev) => {
      if (!prev && currentTime >= Math.max(0.05, durationRef.current - 0.02)) {
        setCurrentTime(0);
      }
      return !prev;
    });
  }, [currentTime]);

  const stepFrames = useCallback(
    (deltaFrames: number) => {
      stop();
      const frameStep = 1 / Math.max(1, fps);
      setCurrentTime((prev) => {
        const maxDur = Math.max(0, durationRef.current);
        return Math.max(0, Math.min(maxDur, prev + deltaFrames * frameStep));
      });
    },
    [fps, stop]
  );

  useEffect(() => {
    if (!isPlaying) {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      return;
    }

    lastFrameTimeRef.current = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - lastFrameTimeRef.current) / 1000);
      lastFrameTimeRef.current = now;

      setCurrentTime((prev) => {
        const maxDur = Math.max(0.1, durationRef.current);
        const next = prev + dt;
        if (next >= maxDur) {
          if (loopRef.current) {
            return 0;
          }
          setIsPlaying(false);
          return maxDur;
        }
        return next;
      });

      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);

    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [isPlaying]);

  return {
    currentTime,
    isPlaying,
    loop,
    setLoop,
    seek,
    togglePlay,
    stop,
    stepFrames,
  };
}
