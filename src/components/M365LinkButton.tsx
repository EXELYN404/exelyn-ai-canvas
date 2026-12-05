import { signInWithMicrosoft } from "#/extensions/exelyn";

export interface M365LinkButtonProps {
  connected?: boolean;
  onDisconnect?: () => void;
}

function Microsoft365Icon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden
    >
      <rect x="1" y="1" width="10" height="10" fill="#F25022" />
      <rect x="13" y="1" width="10" height="10" fill="#7FBA00" />
      <rect x="1" y="13" width="10" height="10" fill="#00A4EF" />
      <rect x="13" y="13" width="10" height="10" fill="#FFB900" />
    </svg>
  );
}

export function M365LinkButton({
  connected = false,
  onDisconnect,
}: M365LinkButtonProps) {
  if (connected) {
    return (
      <div className="flex items-center gap-2">
        <Microsoft365Icon className="h-5 w-5" />
        <span className="text-sm text-green-600">Terhubung</span>
        {onDisconnect && (
          <button
            type="button"
            onClick={onDisconnect}
            className="text-sm text-red-600 underline"
          >
            Putuskan Tautan
          </button>
        )}
      </div>
    );
  }
  return (
    <button
      type="button"
      onClick={() => signInWithMicrosoft()}
      className="flex items-center gap-2 rounded-md bg-[#0078D4] px-3 py-1.5 text-sm font-medium text-white hover:bg-[#106EBE]"
    >
      <Microsoft365Icon className="h-4 w-4" />
      Tautkan Microsoft 365
    </button>
  );
}

export default M365LinkButton;
