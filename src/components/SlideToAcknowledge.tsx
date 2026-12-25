import { useRef, useState } from 'react';
import type { PointerEvent } from 'react';
import { Check, ChevronsRight } from 'lucide-react';

/**
 * Slide the knob across, or just tap / press Enter: people with limited
 * dexterity or a keyboard must never have to complete a drag.
 */
export function SlideToAcknowledge({ tone, onConfirm }: { tone: string; onConfirm: () => void }) {
  const [offset, setOffset] = useState(0);
  const drag = useRef<{ startX: number; max: number; moved: boolean } | null>(null);
  const suppressClick = useRef(false);

  const onPointerDown = (e: PointerEvent<HTMLButtonElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { startX: e.clientX, max: e.currentTarget.clientWidth - 56, moved: false };
    suppressClick.current = false;
  };
  const onPointerMove = (e: PointerEvent<HTMLButtonElement>) => {
    if (!drag.current) return;
    const dx = e.clientX - drag.current.startX;
    if (Math.abs(dx) > 6) drag.current.moved = true;
    setOffset(Math.max(0, Math.min(drag.current.max, dx)));
  };
  const finish = () => {
    if (!drag.current) return;
    const { max, moved } = drag.current;
    drag.current = null;
    if (moved) {
      suppressClick.current = true;
      if (offset > max * 0.6) onConfirm();
    }
    setOffset(0);
  };

  return (
    <button
      type="button"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={finish}
      onPointerCancel={finish}
      onClick={() => {
        if (suppressClick.current) {
          suppressClick.current = false;
          return;
        }
        onConfirm();
      }}
      className="relative flex h-14 w-full max-w-md cursor-pointer touch-pan-y select-none items-center justify-center rounded-full border border-white/35 bg-white/15 pl-14 pr-5 text-base font-semibold text-white"
    >
      <span
        aria-hidden="true"
        className="absolute left-1 top-1/2 flex h-12 w-12 items-center justify-center rounded-full bg-white"
        style={{ transform: `translate(${offset}px, -50%)`, color: tone }}
      >
        <Check className="h-6 w-6" strokeWidth={2.6} />
      </span>
      Acknowledge
      <ChevronsRight aria-hidden="true" className="slide-hint ml-2 h-5 w-5" />
    </button>
  );
}
