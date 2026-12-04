import { useState, useSyncExternalStore } from 'react';
import { Download } from 'lucide-react';
import {
  canInstall,
  promptInstall,
  subscribeInstallPrompt,
} from '../lib/pwa';

interface InstallAppButtonProps {
  /** Extra classes appended to the default styling. */
  className?: string;
}

/**
 * "Install App" button. Renders nothing until the browser offers an install
 * prompt (captured in src/lib/pwa.ts), so it is safe to place anywhere —
 * e.g. Navbar or Footer — and simply stays hidden on unsupported browsers
 * or once the app is installed.
 */
export function InstallAppButton({ className = '' }: InstallAppButtonProps) {
  const installAvailable = useSyncExternalStore(
    subscribeInstallPrompt,
    canInstall,
    () => false,
  );
  const [prompting, setPrompting] = useState(false);

  if (!installAvailable) return null;

  const handleClick = async () => {
    setPrompting(true);
    try {
      await promptInstall();
    } finally {
      setPrompting(false);
    }
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={prompting}
      className={`inline-flex items-center gap-2 rounded-xl bg-[#C99A3E] px-4 py-2.5 text-xs font-bold text-[#071A36] shadow-md transition-all hover:bg-[#D9AE57] disabled:cursor-not-allowed disabled:opacity-60 ${className}`}
    >
      <Download className="h-4 w-4" aria-hidden="true" />
      Install App
    </button>
  );
}

export default InstallAppButton;
