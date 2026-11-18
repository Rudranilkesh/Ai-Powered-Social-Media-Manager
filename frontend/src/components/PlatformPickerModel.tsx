import { CheckCircleIcon, ExternalLinkIcon, XIcon } from "lucide-react";
import { useEffect, useRef } from "react";
import { PLATFORMS } from "../assets/assets";

interface PlatformPickerModelProps {
    connectedIds: string[];
    connecting: string | null;
    onClose: () => void;
    onConnect: (platformId: string) => void;
    error?: string;
}

const PlatformPickerModel = ({ connectedIds, connecting, onClose, onConnect, error }: PlatformPickerModelProps) => {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="platform-picker-heading"
      onCancel={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      className="fixed inset-0 m-auto max-h-[calc(100dvh_-_2rem)] w-[calc(100%_-_2rem)] max-w-md overflow-y-auto rounded-2xl border border-line bg-surface p-0 text-ink shadow-2xl backdrop:bg-ink/40 backdrop:backdrop-blur-sm"
    >
      <div>
        {/*Header*/}
        <div className="flex items-center justify-between border-b border-line px-6 py-4">
          <h3 id="platform-picker-heading" className="text-sm font-medium text-ink">Choose a Platform</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close platform picker"
            autoFocus
            className="flex size-9 items-center justify-center rounded-lg text-ink-muted hover:bg-surface-soft hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
          >
            <XIcon aria-hidden="true" className="size-4" />
          </button>
        </div>

        {/*Platform list*/}
        {error && <p role="alert" className="mx-4 mt-4 rounded-lg bg-surface-soft px-4 py-3 text-sm text-negative">{error}</p>}
        <div className="space-y-2 p-4">
          {PLATFORMS.map((p) => {
            const isConnected = connectedIds.includes(p.id);
            const isConnecting = connecting === p.id;

            return (
              <button
                key={p.id}
                type="button"
                disabled={isConnected || connecting !== null}
                onClick={() => onConnect(p.id)}
                className="flex min-h-20 w-full items-center gap-4 rounded-xl px-3 py-4 text-left hover:bg-canvas focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:cursor-not-allowed"
              >
                {/*icon*/}
                <div className="shrink-0 p-1">
                  <p.icon aria-hidden="true" className={`size-5 ${isConnected ? "text-brand" : "text-ink"}`} />
                </div>

                {/*Lable*/}
                <div className="flex-1 min-w-0">
                  <div className={`text-sm ${isConnected ? "text-brand" : "text-ink"}`}>
                    {p.name}
                  </div>
                  <div className="mt-1 text-xs text-ink-muted">{isConnecting ? "Connecting..." : isConnected ? "Already connected" : p.description}</div>
                </div>

                {/* Status */}
                {isConnected && <CheckCircleIcon className="size-4 text-positive shrink-0" />}
                {isConnecting && (
                  <div
                    role="status"
                    aria-label={`Connecting to ${p.name}`}
                    className="size-4 border-2 border-brand border-t-transparent rounded-full animate-spin shrink-0"
                  />
                )}
                {!isConnected && !isConnecting && (
                  <ExternalLinkIcon className="size-3.5 text-ink-muted shrink-0" />
                )}
              </button>
            );
          })}
        </div>
      </div>
    </dialog>
  );
};

export default PlatformPickerModel;
