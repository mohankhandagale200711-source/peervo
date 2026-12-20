import { useState } from 'react';
import { useToast } from '../context/ToastContext';
import { Check, CheckCheck } from 'lucide-react';
import { getMediaUrl } from '../utils/urlHelper';

export default function MessageBubble({ message, isOwn, onEdit, onDelete }) {
  const { confirm } = useToast();
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState('');
  const [saving, setSaving] = useState(false);
  const save = async (event) => {
    event.preventDefault();
    if (!text.trim() || saving) return;
    setSaving(true);
    try { if (await onEdit(message._id, text)) setEditing(false); }
    finally { setSaving(false); }
  };
  const remove = async () => {
    if (await confirm('Delete this message for everyone?')) await onDelete(message._id);
  };
  const formattedTime = message.createdAt
    ? new Date(message.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    : '';

  return (
    <div className={`flex items-end gap-2 my-2 ${isOwn ? 'justify-end' : 'justify-start'}`}>
      {!isOwn && (
        <div className="flex-shrink-0">
          {message.senderId?.profilePic ? (
            <img
              src={getMediaUrl(message.senderId.profilePic)}
              alt=""
              className="w-7 h-7 rounded-full object-cover border border-slate-700"
              onError={(e) => { e.currentTarget.style.display = 'none'; }}
            />
          ) : (
            <div className="w-7 h-7 rounded-full bg-gradient-to-tr from-indigo-600 to-violet-500 text-white font-bold text-[10px] flex items-center justify-center">
              {message.senderId?.name?.charAt(0) || 'U'}
            </div>
          )}
        </div>
      )}

      <div
        className={`max-w-[78vw] sm:max-w-md px-3 sm:px-4 py-2.5 rounded-2xl shadow-md text-sm leading-relaxed ${
          isOwn
            ? 'bg-indigo-600 text-white rounded-br-none'
            : 'bg-slate-800 text-slate-100 border border-slate-700/60 rounded-bl-none'
        }`}
      >
        {!isOwn && message.senderId?.name && (
          <span className="block text-[10px] font-bold text-indigo-300 mb-0.5">
            {message.senderId.name}
          </span>
        )}

        {editing ? <form onSubmit={save} className="space-y-2">
          <textarea value={text} onChange={(e) => setText(e.target.value)} maxLength={10000} className="w-full rounded-lg bg-slate-900 p-2 text-white" />
          <div className="flex gap-3 text-xs"><button disabled={saving || !text.trim()}>Save</button><button type="button" onClick={() => setEditing(false)}>Cancel</button></div>
        </form> : <p className="whitespace-pre-wrap break-words">{message.text}</p>}

        <div className={`flex items-center justify-end gap-1 mt-1 text-[10px] ${isOwn ? 'text-indigo-200' : 'text-slate-400'}`}>
          <span>{formattedTime}</span>
          {message.editedAt && <span>edited</span>}
          {isOwn && (
            <span>
              {message.status === 'read' ? (
                <CheckCheck className="w-3.5 h-3.5 text-cyan-300 inline" />
              ) : message.status === 'delivered' ? (
                <CheckCheck className="w-3.5 h-3.5 text-indigo-200 inline" />
              ) : (
                <Check className="w-3.5 h-3.5 text-indigo-200 inline" />
              )}
            </span>
          )}
        </div>
        {isOwn && !editing && onEdit && <div className="mt-1 flex justify-end gap-3 text-[10px] text-indigo-100">
          <button onClick={() => { setText(message.text); setEditing(true); }}>Edit</button>
          <button onClick={remove}>Delete</button>
        </div>}
      </div>
    </div>
  );
}
