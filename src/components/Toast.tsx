import { useEffect, type ReactNode } from 'react';
import { CircleAlert, X } from 'lucide-react';

interface ToastProps {
  message: string;
  onDismiss: () => void;
  duration?: number;
  children?: ReactNode;
}

export function Toast({
  message,
  onDismiss,
  duration = 6000,
  children,
}: ToastProps) {
  useEffect(() => {
    if (!duration) return;
    const timer = setTimeout(onDismiss, duration);
    return () => clearTimeout(timer);
  }, [message, onDismiss, duration]);

  return (
    <div className='toast-error' role='alert' aria-atomic='true'>
      <CircleAlert size={22} aria-hidden='true' />
      <div className='toast-content'>
        <strong>Não foi possível enviar o comando</strong>
        <p>{message}</p>
        {children}
      </div>
      <button
        className='toast-dismiss'
        aria-label='Fechar notificação'
        onClick={onDismiss}
      >
        <X size={18} aria-hidden='true' />
      </button>
    </div>
  );
}
