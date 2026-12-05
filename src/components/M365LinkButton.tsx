import { signInWithMicrosoft } from "#/extensions/exelyn";

export interface M365LinkButtonProps {
  connected?: boolean;
  onDisconnect?: () => void;
}

export function M365LinkButton({
  connected = false,
  onDisconnect,
}: M365LinkButtonProps) {
  if (connected) {
    return (
      <div className="flex items-center gap-2">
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
      className="rounded-md bg-blue-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-blue-700"
    >
      Tautkan Microsoft 365
    </button>
  );
}

export default M365LinkButton;
