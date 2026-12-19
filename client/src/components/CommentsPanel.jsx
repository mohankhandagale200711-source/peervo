import React, { useContext, useEffect, useState } from 'react';
import { AuthContext } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import API from '../services/api';

export default function CommentsPanel({ type, itemId }) {
  const { user } = useContext(AuthContext);
  const { notify, confirm } = useToast();
  const [comments, setComments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [error, setError] = useState('');
  const [text, setText] = useState('');
  const [replyTo, setReplyTo] = useState(null);
  const [editing, setEditing] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    API.get(`/comments/${type}/${itemId}`, { signal: controller.signal }).then(({ data }) => {
      if (!controller.signal.aborted) { setComments(data); setError(''); }
    }).catch(() => { if (!controller.signal.aborted) setError('Could not load comments.'); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [type, itemId, loadAttempt]);

  const reset = () => { setText(''); setReplyTo(null); setEditing(null); };
  const submit = async (event) => {
    event.preventDefault();
    if (!text.trim() || busy || loading || error) return;
    setBusy(true);
    try {
      const res = editing
        ? await API.put(`/comments/${editing}`, { text })
        : await API.post(`/comments/${type}/${itemId}`, { text, parentId: replyTo });
      setComments((current) => editing
        ? current.map((c) => c._id?.toString() === editing?.toString() ? res.data : c)
        : [...current, res.data]);
      notify(editing ? 'Comment updated.' : 'Comment posted.');
      reset();
    } catch (err) { notify(err.response?.data?.message || 'Could not save comment.', 'error'); }
    finally { setBusy(false); }
  };
  const remove = async (comment) => {
    if (!await confirm('Delete this comment and its replies?')) return;
    try {
      await API.delete(`/comments/${comment._id}`);
      setComments((current) => current.filter((c) =>
        c._id?.toString() !== comment._id?.toString() &&
        c.parentId?.toString() !== comment._id?.toString()
      ));
      if (editing === comment._id || replyTo === comment._id ||
          comments.some((item) =>
            item._id?.toString() === editing?.toString() &&
            item.parentId?.toString() === comment._id?.toString()
          )) reset();
      notify('Comment deleted.');
    } catch (err) { notify(err.response?.data?.message || 'Could not delete comment.', 'error'); }
  };
  const renderComment = (comment, reply = false) => <div key={comment._id} className={`rounded-xl bg-slate-950/70 p-3 ${reply ? 'ml-5 mt-2' : ''}`}>
    <p className="text-xs font-bold text-indigo-300">{comment.author?.name || 'Student'} <span className="font-normal text-slate-500">· {new Date(comment.createdAt).toLocaleDateString()}</span></p>
    <p className="mt-1 whitespace-pre-wrap break-words text-sm text-slate-200">{comment.text}</p>
    {user && <div className="mt-2 flex gap-3 text-xs text-slate-400">
      {!reply && <button onClick={() => { setReplyTo(comment._id); setEditing(null); setText(''); }}>Reply</button>}
      {(comment.author?._id || comment.author)?.toString() === user?._id?.toString() && <>
        <button onClick={() => { setEditing(comment._id); setReplyTo(null); setText(comment.text); }}>Edit</button>
        <button onClick={() => remove(comment)} className="text-rose-300">Delete</button>
      </>}
    </div>}
  </div>;

  return <section className="mt-4 space-y-3 border-t border-slate-800 pt-4">
    <h4 className="font-bold text-white">Discussion</h4>
    {loading ? <p className="text-xs text-slate-400">Loading comments…</p> : error ? <p role="alert" className="text-xs text-rose-300">{error} <button onClick={() => setLoadAttempt((n) => n + 1)} className="underline">Retry</button></p> :
      comments.length === 0 ? <p className="text-xs text-slate-400">Be the first to comment.</p> : comments.filter((c) => !c.parentId).map((root) =>
        <React.Fragment key={root._id}>{renderComment(root)}{comments.filter((c) => c.parentId === root._id).map((c) => renderComment(c, true))}</React.Fragment>)}
    {user && !loading && !error && <form onSubmit={submit} className="space-y-2">
      {(replyTo || editing) && <div className="text-xs text-indigo-300">{editing ? 'Editing comment' : 'Replying to comment'} <button type="button" onClick={reset} className="underline">Cancel</button></div>}
      <textarea value={text} onChange={(e) => setText(e.target.value)} maxLength={2000} placeholder="Write a comment…" required className="w-full rounded-xl bg-slate-800 p-3 text-sm text-white" />
      <button disabled={busy || !text.trim()} className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-bold text-white disabled:opacity-50">{editing ? 'Save edit' : 'Post comment'}</button>
    </form>}
  </section>;
}
