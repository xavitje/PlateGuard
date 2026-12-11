import { useEffect, useRef, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { AllergyInfo } from '../allergy-info';

const LONG_PRESS_MS = 500;

/**
 * Holding a button down opens the info instead of the tap. Right-click and the touch context menu
 * open it too. The info stays reachable without holding through the guide button (keyboard,
 * screen readers, people who don't know the gesture).
 */
export function useLongPress(onLong: () => void) {
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const fired = useRef(false);
  const stop = () => clearTimeout(timer.current);
  useEffect(() => stop, []);
  const fire = () => {
    fired.current = true;
    onLong();
  };
  return {
    onPointerDown: () => {
      fired.current = false;
      stop();
      timer.current = setTimeout(fire, LONG_PRESS_MS);
    },
    onPointerUp: stop,
    onPointerLeave: stop,
    onPointerCancel: stop,
    onContextMenu: (e: { preventDefault: () => void }) => {
      e.preventDefault();
      stop();
      if (!fired.current) fire();
    },
    /** True once when the press that just ended was a long one: skip the click. */
    consumeLong: () => {
      const was = fired.current;
      fired.current = false;
      return was;
    },
  };
}

function Sheet({
  labelledBy,
  onClose,
  children,
}: {
  labelledBy: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const close = useRef<HTMLButtonElement>(null);
  const { t } = useTranslation();
  useEffect(() => close.current?.focus(), []);
  return (
    <div
      className="fixed inset-0 z-50 grid items-end bg-black/40 p-3 sm:place-items-center"
      onClick={(e) => e.target === e.currentTarget && onClose()}
      onKeyDown={(e) => e.key === 'Escape' && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        className="grid max-h-[85dvh] w-full max-w-md gap-3 overflow-y-auto rounded-[22px] bg-card p-5 shadow-xl"
      >
        {children}
        <button
          ref={close}
          type="button"
          onClick={onClose}
          className="press min-h-11 rounded-full bg-mist px-4 shadow-[inset_0_0_0_1px_var(--pg-line-strong)] text-[15px] font-semibold"
        >
          {t('tables:info.close')}
        </button>
      </div>
    </div>
  );
}

function Examples({ info }: { info: AllergyInfo }) {
  const { t } = useTranslation();
  return (
    <>
      <p className="text-[14.5px]">{info.about}</p>
      <div>
        <h3 className="mb-1.5 text-[13px] font-semibold text-soft">{t('tables:info.examples')}</h3>
        <ul className="flex flex-wrap gap-1.5">
          {info.examples.map((e) => (
            <li key={e} className="rounded-full bg-mist px-2.5 py-1 text-[13px]">
              {e}
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}

/** One allergy: what it is and where it hides, with an Add button when it isn't chosen yet. */
export function AllergyInfoDialog({
  name,
  info,
  onAdd,
  onClose,
}: {
  name: string;
  info: AllergyInfo;
  onAdd?: () => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  return (
    <Sheet labelledBy="allergy-info-title" onClose={onClose}>
      <h2 id="allergy-info-title" className="text-[20px] leading-tight font-bold">
        {name}
      </h2>
      <Examples info={info} />
      <p className="text-[12.5px] text-soft">{t('tables:info.note')}</p>
      {onAdd && (
        <button
          type="button"
          onClick={onAdd}
          className="press min-h-11 rounded-full bg-brand px-4 text-[15px] font-semibold text-white"
        >
          {t('tables:info.add')}
        </button>
      )}
    </Sheet>
  );
}

/** Every allergy with an explanation, folded: the way in without holding a button. */
export function AllergyGuide({
  items,
  onClose,
}: {
  items: { key: string; name: string; info: AllergyInfo }[];
  onClose: () => void;
}) {
  const { t } = useTranslation();
  return (
    <Sheet labelledBy="allergy-guide-title" onClose={onClose}>
      <h2 id="allergy-guide-title" className="text-[20px] leading-tight font-bold">
        {t('tables:info.guideTitle')}
      </h2>
      <p className="text-[12.5px] text-soft">{t('tables:info.note')}</p>
      <div className="grid">
        {items.map((i) => (
          <details key={i.key} className="border-b border-line py-2.5 last:border-b-0">
            <summary className="min-h-8 cursor-pointer font-semibold">{i.name}</summary>
            <div className="grid gap-2.5 pt-2">
              <Examples info={i.info} />
            </div>
          </details>
        ))}
      </div>
    </Sheet>
  );
}
