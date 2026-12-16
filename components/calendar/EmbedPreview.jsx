'use client';
// The widget as a club's own site shows it: the frame takes the height the
// list inside asks for, the same way widget.js sizes it.
import { useEffect, useRef, useState } from 'react';

export default function EmbedPreview({ src, rows }) {
  const frame = useRef(null);
  const [height, setHeight] = useState(rows * 52 + 36);
  useEffect(() => {
    const on = (e) => {
      if (e.source !== frame.current?.contentWindow || e.origin !== window.location.origin) return;
      if (e.data?.runcal === 'height' && e.data.h > 0) setHeight(Math.min(Math.ceil(e.data.h), 2400));
    };
    window.addEventListener('message', on);
    return () => window.removeEventListener('message', on);
  }, []);
  return <iframe ref={frame} src={src} title="Widget preview" style={{ width: '100%', height, border: '1px solid var(--line)', borderRadius: 10 }} />;
}
