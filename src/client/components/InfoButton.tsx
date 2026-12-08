import { useId } from 'react';

/**
 * An ⓘ that opens a short explanation. A tap, not a hover: Summer is on her phone.
 * The browser's popover closes it on a tap outside or Escape.
 */
export function InfoButton({ label, children }: { label: string; children: React.ReactNode }) {
  const id = useId();
  return (
    <>
      <button
        type="button"
        popoverTarget={id}
        aria-label={label}
        // The ::after widens the tap area to about 40px without moving the text around the button.
        className="relative inline-flex size-6 items-center justify-center rounded-full text-sm text-slate-500 after:absolute after:-inset-2 after:content-[''] hover:bg-slate-100 hover:text-slate-800"
      >
        ⓘ
      </button>
      <div
        id={id}
        popover="auto"
        className="m-auto w-[min(22rem,calc(100vw-2rem))] rounded-2xl border border-slate-200 bg-white p-4 text-sm text-slate-700 shadow-xl backdrop:bg-slate-900/20"
      >
        {children}
        <button
          type="button"
          popoverTarget={id}
          popoverTargetAction="hide"
          className="mt-3 rounded-lg px-2 py-1 font-medium text-slate-900 hover:bg-slate-100"
        >
          Got it
        </button>
      </div>
    </>
  );
}
