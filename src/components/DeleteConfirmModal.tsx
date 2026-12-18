import { useState } from 'react';
import { AlertTriangle, Trash2 } from 'lucide-react';
import { Modal } from './Modal';

interface DeleteConfirmModalProps {
  open: boolean;
  onClose: () => void;
  onConfirm: () => Promise<void> | void;
  title: string;
  description: string;
  itemName?: string;
  confirmLabel?: string;
}

export function DeleteConfirmModal({
  open,
  onClose,
  onConfirm,
  title,
  description,
  itemName,
  confirmLabel = 'Sim, excluir',
}: DeleteConfirmModalProps) {
  const [deleting, setDeleting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleClose = () => {
    if (deleting) return;
    setErrorMsg(null);
    onClose();
  };

  const handleConfirm = async () => {
    if (deleting) return;
    setErrorMsg(null);
    setDeleting(true);
    try {
      await onConfirm();
      setDeleting(false);
      onClose();
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Não foi possível concluir a exclusão.'
      );
      setDeleting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title={title}
      maxWidthClass="max-w-md"
      zIndexClass="z-[60]"
    >
      <div className="space-y-5">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-lg bg-red-50 dark:bg-rose-950/60 border border-red-200 dark:border-rose-900/80 flex items-center justify-center shrink-0">
            <AlertTriangle
              className="w-4 h-4 text-red-700 dark:text-rose-400"
              aria-hidden="true"
            />
          </div>
          <div className="space-y-1.5 min-w-0">
            <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
              Tem certeza que deseja apagar este item?
            </p>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              {description}
            </p>
          </div>
        </div>

        {itemName && (
          <div className="px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-lg">
            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
              {itemName}
            </p>
          </div>
        )}

        {errorMsg && (
          <p role="alert" className="text-xs font-medium text-red-700 dark:text-rose-400">
            {errorMsg}
          </p>
        )}

        <div className="pt-2 flex items-center justify-end gap-2.5 border-t border-slate-100 dark:border-slate-800">
          <button
            type="button"
            disabled={deleting}
            onClick={handleClose}
            className="px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={deleting}
            onClick={handleConfirm}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-red-700 hover:bg-red-800 dark:bg-rose-600 dark:hover:bg-rose-500 disabled:opacity-50 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            <Trash2 className="w-4 h-4" aria-hidden="true" />
            <span>{deleting ? 'Excluindo...' : confirmLabel}</span>
          </button>
        </div>
      </div>
    </Modal>
  );
}
