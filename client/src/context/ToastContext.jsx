import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { SocketContext } from './SocketContext';

const ToastContext = createContext(null);
export const useToast = () => useContext(ToastContext);

export function ToastProvider({ children }) {
  const { socket } = useContext(SocketContext);
  const [toasts, setToasts] = useState([]);
  const [question, setQuestion] = useState(null);
  const timers = useRef(new Map());
  const resolver = useRef(null);
  const sequence = useRef(0);
  const dismiss = useCallback((id) => {
    clearTimeout(timers.current.get(id));
    timers.current.delete(id);
    setToasts((items) => items.filter((item) => item.id !== id));
  }, []);
  const notify = useCallback((message, kind = 'success') => {
    const id = ++sequence.current;
    setToasts((items) => [...items.slice(-3), { id, message, kind }]);
    timers.current.set(id, setTimeout(() => dismiss(id), 4500));
  }, [dismiss]);
  const confirm = useCallback((message) => new Promise((resolve) => {
    if (resolver.current) resolver.current(false);
    resolver.current = resolve;
    setQuestion(message);
  }), []);
  const answer = (value) => {
    resolver.current?.(value);
    resolver.current = null;
    setQuestion(null);
  };
  useEffect(() => {
    if (!socket) return;
    let wasConnected = socket.connected;
    let disconnected = false;
    const onConnect = () => {
      if (wasConnected && disconnected) notify('Connection restored.');
      wasConnected = true;
      disconnected = false;
    };
    const onDisconnect = () => {
      if (wasConnected) notify('Connection lost. Reconnecting…', 'error');
      disconnected = true;
    };
    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    return () => { socket.off('connect', onConnect); socket.off('disconnect', onDisconnect); };
  }, [socket, notify]);
  useEffect(() => () => {
    timers.current.forEach(clearTimeout);
    resolver.current?.(false);
  }, []);

  return <ToastContext.Provider value={{ notify, confirm }}>
    {children}
    <div className="fixed bottom-4 left-3 right-3 sm:left-auto sm:right-4 z-[100] flex w-auto sm:max-w-sm flex-col gap-2" style={{ bottom: 'calc(1rem + env(safe-area-inset-bottom, 0px))' }} aria-live="polite">
      {toasts.map((toast) => <div key={toast.id} className={`rounded-xl border px-4 py-3 text-sm text-white shadow-xl ${toast.kind === 'error' ? 'border-rose-500 bg-rose-950' : 'border-emerald-500 bg-slate-900'}`}>
        <button onClick={() => dismiss(toast.id)} className="float-right ml-4" aria-label="Dismiss notification">×</button>{toast.message}
      </div>)}
    </div>
    {question && <div className="fixed inset-0 z-[110] flex items-center justify-center bg-black/70 p-4" role="alertdialog" aria-modal="true" aria-label="Confirm action">
      <div className="w-full max-w-sm rounded-2xl border border-slate-700 bg-slate-900 p-6 text-white shadow-xl">
        <p className="mb-5">{question}</p>
        <div className="flex justify-end gap-3">
          <button autoFocus onClick={() => answer(false)} className="rounded-lg bg-slate-700 px-4 py-2">Cancel</button>
          <button onClick={() => answer(true)} className="rounded-lg bg-rose-600 px-4 py-2">Confirm</button>
        </div>
      </div>
    </div>}
  </ToastContext.Provider>;
}
