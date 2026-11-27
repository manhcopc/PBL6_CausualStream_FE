import { useEffect, useRef, useState, type RefObject } from 'react';
import type { StreamObservationDto } from '@/adapters/api/contracts';

interface OverlayBox {
  key: string;
  label: string;
  left: number;
  top: number;
  width: number;
  height: number;
}

export function PersonOverlay({ videoRef, observation, fileVideo = false }: {
  videoRef: RefObject<HTMLVideoElement | null>;
  observation: StreamObservationDto | null;
  fileVideo?: boolean;
}) {
  const overlayRef = useRef<HTMLDivElement>(null);
  const receivedAtRef = useRef(0);
  const [boxes, setBoxes] = useState<OverlayBox[]>([]);
  const [fresh, setFresh] = useState(false);

  useEffect(() => { receivedAtRef.current = performance.now(); }, [observation]);

  useEffect(() => {
    let timer = 0;
    const draw = () => {
      const video = videoRef.current;
      const overlay = overlayRef.current;
      if (!observation || !video || !overlay || !video.videoWidth ||
          performance.now() - receivedAtRef.current > 800) {
        setBoxes((current) => current.length ? [] : current);
        setFresh(false);
      } else {
        setFresh(true);
        const stage = overlay.getBoundingClientRect();
        const rect = video.getBoundingClientRect();
        const scale = Math.min(rect.width / video.videoWidth, rect.height / video.videoHeight);
        const contentWidth = video.videoWidth * scale;
        const contentHeight = video.videoHeight * scale;
        const offsetX = rect.left - stage.left + (rect.width - contentWidth) / 2;
        const offsetY = rect.top - stage.top + (rect.height - contentHeight) / 2;
        const next = observation.persons.flatMap((person) => {
          if (fileVideo && (video.currentTime * 1000 - person.bbox_timestamp_ms > 800 ||
            person.bbox_timestamp_ms - video.currentTime * 1000 > 150)) return [];
          const [x1, y1, x2, y2] = person.bbox;
          return [{
            key: `${person.track_id}:${person.generation}`,
            label: person.track_id,
            left: offsetX + x1 * contentWidth,
            top: offsetY + y1 * contentHeight,
            width: (x2 - x1) * contentWidth,
            height: (y2 - y1) * contentHeight,
          }];
        });
        setBoxes(next);
      }
      timer = window.setTimeout(draw, 100);
    };
    timer = window.setTimeout(draw, 0);
    return () => window.clearTimeout(timer);
  }, [fileVideo, observation, videoRef]);

  return <div className="person-overlay" ref={overlayRef} aria-label="Khung nhận diện người">
    {boxes.map((box) => <div className="person-overlay-box" key={box.key} style={{
      left: box.left, top: box.top, width: box.width, height: box.height,
    }}><span>{box.label}</span></div>)}
    {observation && fresh
      ? <div className="person-overlay-count">{boxes.length} người được quan sát</div> : null}
  </div>;
}
