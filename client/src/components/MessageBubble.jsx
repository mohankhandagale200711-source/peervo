import { useState } from 'react';
import { useToast } from '../context/ToastContext';
import { Check, CheckCheck, Pencil, Trash2, Sparkles } from 'lucide-react';
import { getMediaUrl } from '../utils/urlHelper';

export default function MessageBubble({ message, isOwn, onEdit, onDelete }) {
  const { confirm } = useToast();
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState('');
  const [saving, setSaving] = useState(false);

  const isAiMessage = message.senderId?.email === 'ai@peervo.bot';

  const save = async (event) => {
    event.preventDefault();
    if (!text.trim() || saving) return;
    setSaving(true);
    try {
      if (await onEdit(message._id, text)) setEditing(false);
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    if (await confirm('Delete this message for everyone?')) await onDelete(message._id);
  };

  const formattedTime = message.createdAt
    ? new Date(message.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    : '';

  return (
    <div className={`group flex items-end gap-2.5 my-2.5 ${isOwn ? 'justify-end' : 'justify-start'}`}>
      {!isOwn && (
        <div className="flex-shrink-0 mb-0.5">
          {isAiMessage ? (
            <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-primary-strong to-cyan-600 text-white flex items-center justify-center shadow-sm">
              <Sparkles className="w-4 h-4" />
            </div>
          ) : message.senderId?.profilePic ? (
            <img
              src={getMediaUrl(message.senderId.profilePic)}
              alt=""
              className="w-8 h-8 rounded-xl object-cover border border-line shadow-sm"
              onError={(e) => { e.currentTarget.style.display = 'none'; }}
            />
          ) : (
            <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-primary to-indigo-400 text-white font-bold text-xs flex items-center justify-center shadow-sm">
              {message.senderId?.name?.charAt(0) || 'U'}
            </div>
          )}
        </div>
      )}

      <div
        className={`relative max-w-[80vw] sm:max-w-lg px-4 py-2.5 rounded-2xl text-sm leading-relaxed transition ${
          isOwn
            ? 'bg-gradient-to-br from-primary to-primary-strong text-white rounded-br-md shadow-md'
            : isAiMessage
            ? 'bg-white text-ink border border-cyan-300/80 rounded-bl-md shadow-sm'
            : 'bg-white text-ink border border-line rounded-bl-md shadow-sm'
        }`}
      >
        {!isOwn && message.senderId?.name && (
          <div className="flex items-center gap-1.5 mb-1">
            <span className={`text-[11px] font-bold ${isAiMessage ? 'text-cyan-700' : 'text-primary-strong'}`}>
              {message.senderId.name}
            </span>
            {isAiMessage && (
              <span className="text-[9px] font-extrabold uppercase tracking-wider px-1.5 py-0.5 rounded bg-cyan-50 text-cyan-700 border border-cyan-200">
                AI
              </span>
            )}
          </div>
        )}

        {editing ? (
          <form noValidate onSubmit={save} className="space-y-2 min-w-[200px]">
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              maxLength={10000}
              rows={2}
              autoFocus
              className="w-full rounded-xl border border-line bg-white p-2.5 text-sm text-ink focus:outline-none focus:border-primary resize-none"
            />
            <div className="flex items-center justify-end gap-2 text-xs">
              <button
                type="button"
                onClick={() => setEditing(false)}
                className="px-2.5 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-white font-semibold transition"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving || !text.trim()}
                className="px-3 py-1 rounded-lg bg-white text-primary-strong font-bold hover:bg-primary-soft transition disabled:opacity-60"
              >
                {saving ? 'Saving…' : 'Save'}
              </button>
            </div>
          </form>
        ) : (
          <p className="whitespace-pre-wrap break-words">{message.text}</p>
        )}

        <div
          className={`flex items-center justify-between gap-3 mt-1.5 text-[10px] ${
            isOwn ? 'text-on-primary-muted' : 'text-muted'
          }`}
        >
          {isOwn && !editing && onEdit ? (
            <div className="flex items-center gap-2 opacity-80 sm:opacity-0 sm:group-hover:opacity-100 focus-within:opacity-100 transition">
              <button
                type="button"
                onClick={() => { setText(message.text); setEditing(true); }}
                className="inline-flex items-center gap-0.5 text-on-primary-muted hover:text-white transition"
                title="Edit message"
              >
                <Pencil className="w-3 h-3" />
                <span>Edit</span>
              </button>
              <button
                type="button"
                onClick={remove}
                className="inline-flex items-center gap-0.5 text-on-primary-muted hover:text-rose-100 transition"
                title="Delete message"
              >
                <Trash2 className="w-3 h-3" />
                <span>Delete</span>
              </button>
            </div>
          ) : (
            <span />
          )}

          <div className="flex items-center gap-1 ml-auto shrink-0">
            <span>{formattedTime}</span>
            {message.editedAt && <span className="italic opacity-85">• edited</span>}
            {isOwn && (
              <span className="ml-0.5 inline-flex items-center" title={message.status || 'sent'}>
                {message.status === 'read' ? (
                  <CheckCheck className="w-3.5 h-3.5 text-cyan-200" />
                ) : message.status === 'delivered' ? (
                  <CheckCheck className="w-3.5 h-3.5 text-on-primary-muted" />
                ) : (
                  <Check className="w-3.5 h-3.5 text-on-primary-muted" />
                )}
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
