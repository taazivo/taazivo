"use client";

import { useEffect, useState } from "react";

export function CutoffCountdown({ serverNow, deadline }: { serverNow: number; deadline: number }) {
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    const start = performance.now();
    const timer = window.setInterval(() => setElapsed(performance.now() - start), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const remaining = Math.max(0, Math.floor((deadline - serverNow - elapsed) / 1000));
  if (remaining === 0) return <p className="admin-countdown">Cutoff reached</p>;

  return <p className="admin-countdown">{Math.floor(remaining / 3600)}h {Math.floor(remaining / 60) % 60}m remaining</p>;
}
