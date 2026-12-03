'use client';

import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react';

type Key = string | number;

type Props = {
  /** Changing this plays the swap. */
  id: Key;
  children: ReactNode;
  /** 1 moves forward (up or to the left), -1 moves back. */
  dir?: 1 | -1;
  axis?: 'x' | 'y';
  ms?: number;
  className?: string;
  /** Classes for the element that wraps each piece of content. */
  itemClassName?: string;
};

/**
 * Swaps one piece of content for another in place. The old content leaves one way while the
 * new content follows it in, and the box's height moves with it so nothing below jumps.
 */
export function Swap({
  id,
  children,
  dir = 1,
  axis = 'y',
  ms = 520,
  className = '',
  itemClassName = '',
}: Props) {
  const last = useRef<{ id: Key; node: ReactNode }>({ id, node: children });
  const current = useRef<HTMLDivElement>(null);
  const [leaving, setLeaving] = useState<{ id: Key; node: ReactNode } | null>(null);
  const [entered, setEntered] = useState<Key | null>(null);
  const [height, setHeight] = useState<number | null>(null);
  const [ready, setReady] = useState(false);

  // Runs before the browser paints, so the old content is back on screen for its exit.
  useLayoutEffect(() => {
    if (last.current.id === id) return;
    setLeaving(last.current);
    setEntered(id);
    // The exit animation's end clears the old content. The timer covers reduced motion, where
    // the old content is hidden straight away and no animation runs.
    const timer = setTimeout(() => setLeaving(null), ms + 1500);
    return () => clearTimeout(timer);
  }, [id, ms]);

  useEffect(() => {
    last.current = { id, node: children };
  });

  useLayoutEffect(() => {
    const element = current.current;
    if (!element) return;
    const measure = () => setHeight(element.offsetHeight);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [id]);

  // The height only animates after the first measurement, so the page doesn't grow in on load.
  useEffect(() => {
    const frame = requestAnimationFrame(() => setReady(true));
    return () => cancelAnimationFrame(frame);
  }, []);

  // Up and down, the content only drifts a short way and fades, so it never meets a clipped
  // edge. Sideways, it slides the whole way across the panel that holds it.
  const shift = (sign: number) =>
    axis === 'y' ? `translateY(calc(${sign} * min(46%, 20px)))` : `translateX(${sign * 104}%)`;

  return (
    <div
      className={`rb-swap ${axis === 'y' ? 'rb-swap-soft' : ''} ${ready ? 'rb-swap-ready' : ''} ${className}`}
      style={{ height: height ?? undefined, '--rb-ms': `${ms}ms` } as CSSProperties}
    >
      {leaving && (
        <div
          key={`out-${leaving.id}`}
          aria-hidden="true"
          ref={(element) => element?.setAttribute('inert', '')}
          className={`rb-out ${itemClassName}`}
          onAnimationEnd={(event) => {
            if (event.target === event.currentTarget) setLeaving(null);
          }}
          style={{ '--rb-to': shift(-dir) } as CSSProperties}
        >
          {leaving.node}
        </div>
      )}
      <div
        key={id}
        ref={current}
        className={`${entered === id ? 'rb-in' : ''} ${itemClassName}`}
        style={{ '--rb-from': shift(dir) } as CSSProperties}
      >
        {children}
      </div>
    </div>
  );
}
