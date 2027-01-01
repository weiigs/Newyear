import { FormEvent, useEffect, useRef, useState } from 'react';
import { Check, Copy, X } from 'lucide-react';
import {
  buildCardShareUrl,
  sanitizeMessage,
  sanitizeName,
} from '../utils/cardParams';

interface PersonalizeModalProps {
  open: boolean;
  initialTo: string;
  initialFrom: string;
  initialMsg: string;
  onClose: () => void;
  onApply: (to: string, from: string, msg: string) => void;
}

const MAX_MSG_LEN = 160;

export function PersonalizeModal({
  open,
  initialTo,
  initialFrom,
  initialMsg,
  onClose,
  onApply,
}: PersonalizeModalProps) {
  const [toInput, setToInput] = useState(initialTo);
  const [fromInput, setFromInput] = useState(initialFrom);
  const [msgInput, setMsgInput] = useState(initialMsg);
  const [copied, setCopied] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setToInput(initialTo);
      setFromInput(initialFrom);
      setMsgInput(initialMsg);
      setCopied(false);
      const timer = window.setTimeout(() => {
        inputRef.current?.focus();
      }, 40);
      return () => window.clearTimeout(timer);
    }
  }, [open, initialTo, initialFrom, initialMsg]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const previewUrl =
    typeof window !== 'undefined'
      ? buildCardShareUrl(window.location.href, toInput, fromInput, msgInput)
      : '';

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    onApply(
      sanitizeName(toInput),
      sanitizeName(fromInput),
      sanitizeMessage(msgInput)
    );
    onClose();
  };

  const handleCopy = async () => {
    const cleanTo = sanitizeName(toInput);
    const cleanFrom = sanitizeName(fromInput);
    const cleanMsg = sanitizeMessage(msgInput);
    onApply(cleanTo, cleanFrom, cleanMsg);

    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(previewUrl);
      } else {
        const area = document.createElement('textarea');
        area.value = previewUrl;
        area.style.position = 'fixed';
        area.style.opacity = '0';
        document.body.appendChild(area);
        area.select();
        document.execCommand('copy');
        document.body.removeChild(area);
      }
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 px-4"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="personalize-dialog-title"
        className="w-full max-w-md border border-[#262626] bg-[#0a0a0a] p-6 text-[#ededed]"
      >
        <div className="mb-5 flex items-center justify-between gap-4 border-b border-[#1c1c1c] pb-4">
          <h2
            id="personalize-dialog-title"
            className="font-display text-lg font-semibold tracking-tight text-white"
          >
            Personalize Card Link
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close personalization dialog"
            className="flex h-9 w-9 items-center justify-center border border-[#262626] bg-[#111111] text-[#999999] transition-colors hover:border-[#444444] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1793d1]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="recipient-name"
              className="mb-1.5 block text-xs text-[#9a9a9a]"
            >
              Recipient Name (optional)
            </label>
            <input
              ref={inputRef}
              id="recipient-name"
              type="text"
              maxLength={28}
              value={toInput}
              onChange={(e) => setToInput(e.target.value)}
              placeholder="e.g. Alex"
              className="w-full border border-[#2a2a2a] bg-black px-3 py-2.5 text-sm text-white placeholder-[#555555] transition-colors focus:border-[#1793d1] focus:outline-none"
            />
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label
                htmlFor="wish-message"
                className="text-xs text-[#9a9a9a]"
              >
                Wish Message (optional)
              </label>
              <span className="text-[11px] tabular-nums text-[#666666]">
                {msgInput.length} / {MAX_MSG_LEN}
              </span>
            </div>
            <textarea
              id="wish-message"
              rows={3}
              maxLength={MAX_MSG_LEN}
              value={msgInput}
              onChange={(e) => setMsgInput(e.target.value)}
              placeholder="Wishing you bright ideas, warm moments, and clean deploys in 2027."
              className="w-full resize-none border border-[#2a2a2a] bg-black px-3 py-2.5 text-sm leading-relaxed text-white placeholder-[#555555] transition-colors focus:border-[#1793d1] focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="sender-name"
              className="mb-1.5 block text-xs text-[#9a9a9a]"
            >
              From (optional)
            </label>
            <input
              id="sender-name"
              type="text"
              maxLength={28}
              value={fromInput}
              onChange={(e) => setFromInput(e.target.value)}
              placeholder="e.g. Your name"
              className="w-full border border-[#2a2a2a] bg-black px-3 py-2.5 text-sm text-white placeholder-[#555555] transition-colors focus:border-[#1793d1] focus:outline-none"
            />
          </div>

          <div className="border border-[#1f1f1f] bg-black p-3">
            <div className="mb-1 text-[11px] text-[#777777]">
              Recipient Card URL (opens cleanly without controls)
            </div>
            <div
              data-testid="share-url-preview"
              className="truncate text-xs text-[#a8d8f5]"
              title={previewUrl}
            >
              {previewUrl}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex min-h-[42px] items-center gap-2 border border-[#2e2e2e] bg-[#111111] px-4 py-2 text-xs font-medium text-[#ededed] transition-colors hover:border-[#525252] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1793d1] whitespace-nowrap shrink-0"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-[#00c853]" aria-hidden="true" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Copy Link</span>
                </>
              )}
            </button>
            <button
              type="submit"
              className="inline-flex min-h-[42px] items-center bg-[#ededed] px-5 py-2 text-xs font-semibold text-black transition-colors hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1793d1] whitespace-nowrap shrink-0"
            >
              Preview on Card
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
