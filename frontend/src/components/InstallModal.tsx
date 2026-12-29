import { useState } from 'react';
import { Check, Copy, Download, Monitor, Smartphone, X } from 'lucide-react';

interface InstallModalProps {
  canPromptInstall: boolean;
  onTriggerPrompt: () => void;
  onClose: () => void;
}

export function InstallModal({ canPromptInstall, onTriggerPrompt, onClose }: InstallModalProps) {
  const [copied, setCopied] = useState(false);

  const currentUrl =
    typeof window !== 'undefined'
      ? window.location.href.split('#')[0]
      : 'https://farhansohail07.github.io/terrasense-ai/';

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(currentUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div
      className="fixed inset-0 z-[3000] bg-[#161D19]/50 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-white border border-[#BBCABF] rounded-2xl max-w-lg w-full p-5 sm:p-6 shadow-2xl space-y-4 max-h-[90dvh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <img
              src={`${import.meta.env.BASE_URL}icon-192.png`}
              alt="TerraSense AI"
              className="w-11 h-11 rounded-xl border border-[#D7E6DB] shrink-0"
            />
            <div>
              <span className="text-[11px] font-mono uppercase tracking-widest text-[#006C49] font-semibold">
                Installable App (PWA)
              </span>
              <h3 className="font-headline text-xl font-semibold text-[#161D19] leading-tight">
                Install TerraSense AI
              </h3>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full text-[#3C4A42] hover:bg-[#EEF6EE] cursor-pointer"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {canPromptInstall && (
          <button
            type="button"
            onClick={() => {
              onTriggerPrompt();
              onClose();
            }}
            className="w-full py-3 px-4 rounded-xl bg-[#006C49] hover:bg-[#005538] text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <Download className="w-4 h-4" />
            Install TerraSense AI Now (1-Click)
          </button>
        )}

        <div className="space-y-3 text-sm text-[#3C4A42]">
          <div className="rounded-xl bg-[#F4FBF4] border border-[#D7E6DB] p-4 space-y-2">
            <div className="flex items-center gap-2 font-semibold text-[#161D19]">
              <Smartphone className="w-4 h-4 text-[#006C49] shrink-0" />
              <span>Android &amp; iPhone (Works Offline, No Laptop Needed)</span>
            </div>
            <div className="flex items-center gap-2 bg-white border border-[#D7E6DB] rounded-lg px-2.5 py-1.5">
              <code className="font-mono text-[11px] text-[#161D19] truncate flex-1">
                {currentUrl}
              </code>
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1 rounded-md bg-[#EEF6EE] hover:bg-[#E3EAE3] px-2 py-1 text-[11px] font-medium text-[#006C49] shrink-0 cursor-pointer"
              >
                {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? 'Copied' : 'Copy'}
              </button>
            </div>
            <ol className="text-xs leading-relaxed list-decimal list-inside space-y-1">
              <li>
                Open the link above on your phone browser.
              </li>
              <li>
                <strong>Android (Chrome):</strong> Tap the menu (<strong>⋮</strong>) →{' '}
                <strong>Install app</strong> or <strong>Add to Home screen</strong>.
              </li>
              <li>
                <strong>iPhone (Safari):</strong> Tap <strong>Share</strong> →{' '}
                <strong>Add to Home Screen</strong> → <strong>Add</strong>.
              </li>
            </ol>
          </div>

          <div className="rounded-xl bg-[#F4FBF4] border border-[#D7E6DB] p-4 space-y-1.5">
            <div className="flex items-center gap-2 font-semibold text-[#161D19]">
              <Monitor className="w-4 h-4 text-[#006C49] shrink-0" />
              <span>Windows / Mac Desktop</span>
            </div>
            <p className="text-xs leading-relaxed">
              In Chrome or Edge, click the <strong>Install</strong> icon inside the address bar — or
              use the <strong>TerraSense AI</strong> Desktop shortcut on your Windows laptop.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
