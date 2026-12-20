import { AnimatePresence, motion } from 'framer-motion';
import { Loader2, ShieldAlert, X } from 'lucide-react';

interface ConfirmModalProps {
  open: boolean;
  title: string;
  description: string;
  toolName?: string;
  payloadPreview?: Record<string, unknown>;
  confirmLabel?: string;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmModal({
  open,
  title,
  description,
  toolName,
  payloadPreview,
  confirmLabel = 'Confirm & Execute',
  busy = false,
  onConfirm,
  onCancel,
}: ConfirmModalProps) {
  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onCancel}
            className="absolute inset-0 bg-forest-950/45 backdrop-blur-xs"
          />
          <motion.div
            role="dialog"
            aria-modal="true"
            initial={{ opacity: 0, y: 12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.98 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="relative w-full max-w-md rounded-2xl bg-white border border-ivory-300 shadow-2xl overflow-hidden"
          >
            <div className="flex items-start justify-between gap-4 px-6 pt-6 pb-4">
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-xl bg-gold-100 text-gold-600 flex items-center justify-center shrink-0">
                  <ShieldAlert className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-display text-xl font-medium text-forest-900">{title}</h3>
                  <p className="text-sm text-charcoal-500 mt-1 leading-relaxed">{description}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={onCancel}
                className="p-1.5 rounded-lg text-charcoal-400 hover:text-forest-900 hover:bg-ivory-200 transition-colors"
                aria-label="Close confirmation"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {(toolName || payloadPreview) && (
              <div className="px-6 pb-4">
                <div className="rounded-xl bg-ivory-100 border border-ivory-300 p-3.5 text-xs font-mono text-charcoal-700 overflow-x-auto max-h-56">
                  {toolName && (
                    <div className="text-forest-900 font-medium mb-2">Tool: {toolName}</div>
                  )}
                  {payloadPreview && <pre className="m-0 whitespace-pre-wrap break-all">{JSON.stringify(payloadPreview, null, 2)}</pre>}
                </div>
              </div>
            )}

            <div className="flex items-center justify-end gap-2.5 px-6 py-4 bg-ivory-50 border-t border-ivory-200">
              <button
                type="button"
                onClick={onCancel}
                disabled={busy}
                className="px-4 py-2 text-sm font-medium text-charcoal-700 hover:bg-ivory-200 rounded-xl transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={onConfirm}
                disabled={busy}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-ivory-50 bg-forest-900 hover:bg-forest-800 disabled:opacity-60 rounded-xl transition-colors"
              >
                {busy && <Loader2 className="w-4 h-4 animate-spin" />}
                {confirmLabel}
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
