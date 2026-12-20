import { useState, useContext, useEffect, useRef } from 'react';
import { Download, Bookmark, Sparkles, Tag, Trash2, Star } from 'lucide-react';
import { AuthContext } from '../context/AuthContext';
import API from '../services/api';
import { getMediaUrl } from '../utils/urlHelper';
import { useLocation } from 'react-router-dom';
import CommentsPanel from './CommentsPanel';
import { useToast } from '../context/ToastContext';

export default function NoteCard({ note, isBookmarked: initialBookmarked = false, onDownload, onUpdate, onBookmarkChange, onDelete }) {
  const { user } = useContext(AuthContext);
  const { notify } = useToast();
  const location = useLocation();
  const [showComments, setShowComments] = useState(false);
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    if (params.get('comments') === '1' && params.get('note') === note._id?.toString()) setShowComments(true);
  }, [location.key, location.search, note._id]);
  const [downloads, setDownloads] = useState(note.downloads || 0);
  const [bookmarked, setBookmarked] = useState(initialBookmarked);
  const bookmarkPending = useRef(false);
  const [savingBookmark, setSavingBookmark] = useState(false);
  const [likes, setLikes] = useState(note.likedBy || []);
  const [starring, setStarring] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [actionError, setActionError] = useState('');
  const liked = Boolean(user?._id && likes.some((id) => (id?._id || id)?.toString() === user._id.toString()));

  useEffect(() => {
    setBookmarked(initialBookmarked);
  }, [initialBookmarked]);

  useEffect(() => setLikes(note.likedBy || []), [note.likedBy]);
  useEffect(() => setDownloads(note.downloads || 0), [note.downloads]);

  const handleStar = async () => {
    if (!user || starring) return;
    setStarring(true);
    setActionError('');
    try {
      const res = await API.put(`/notes/${note._id}/star`);
      setLikes(res.data.likedBy || []);
      notify('Star updated.');
      if (onUpdate) onUpdate(res.data);
    } catch (err) {
      setActionError(err.response?.data?.message || 'Could not update the star.');
    } finally {
      setStarring(false);
    }
  };

  const handleDownload = async () => {
    if (downloading) return;
    setDownloading(true);
    setActionError('');
    try {
      const res = await API.get(`/notes/${note._id}/file`, { responseType: 'blob' });
      const url = URL.createObjectURL(res.data);
      const link = document.createElement('a');
      const ext = note.fileUrl?.split('?')[0].match(/\.([a-zA-Z0-9]+)$/)?.[1] ||
        (note.fileType === 'doc' ? 'doc' : note.fileType === 'image' ? 'png' : 'pdf');
      link.href = url;
      link.download = `${note.title || 'note'}.${ext}`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      try {
        const updated = await API.put(`/notes/${note._id}/download`);
        setDownloads(updated.data.downloads);
        if (onDownload) onDownload(note._id);
      } catch {
        setActionError('File downloaded, but the download count could not be updated.');
      }
    } catch {
      setActionError('Could not download this note. Please try again.');
    } finally {
      setDownloading(false);
    }
  };

  const handleBookmark = async () => {
    if (!user || bookmarkPending.current) return;
    bookmarkPending.current = true;
    setSavingBookmark(true);
    setActionError('');
    try {
      if (bookmarked) {
        await API.delete(`/bookmarks/${note._id}`);
        setBookmarked(false);
        onBookmarkChange?.(note._id, false);
      } else {
        await API.post('/bookmarks', { itemType: 'note', itemId: note._id });
        setBookmarked(true);
        onBookmarkChange?.(note._id, true);
      }
      if (onUpdate) onUpdate();
      notify(bookmarked ? 'Bookmark removed.' : 'Note bookmarked.');
    } catch (err) {
      if (err.response?.status === 400 && err.response?.data?.message?.includes('already bookmarked')) {
        setBookmarked(true);
        onBookmarkChange?.(note._id, true);
        return;
      }
      setActionError(err.response?.data?.message || 'Could not update the bookmark.');
    } finally {
      bookmarkPending.current = false;
      setSavingBookmark(false);
    }
  };

  const uploadedById = note.uploadedBy && typeof note.uploadedBy === 'object'
    ? note.uploadedBy._id
    : note.uploadedBy;
  const isOwner = Boolean(user && uploadedById?.toString() === user._id?.toString());

  return (
    <div className="bg-slate-900/80 backdrop-blur-xl border border-slate-800/80 hover:border-indigo-500/40 rounded-2xl sm:rounded-3xl p-4 sm:p-6 shadow-2xl transition-all duration-300 hover:-translate-y-1 hover:shadow-indigo-500/10 flex flex-col justify-between group min-w-0 overflow-hidden">
      <div>
        {/* Course Badge & File Type Pill */}
        <div className="flex items-center justify-between gap-2 mb-3">
          <span className="text-[11px] font-extrabold tracking-wide px-3 py-1 rounded-full bg-indigo-950/80 text-indigo-300 border border-indigo-800/60 flex items-center gap-1 shadow-sm">
            <Sparkles className="w-3 h-3 text-indigo-400" /> {note.course}
          </span>
          <span className="text-[10px] font-extrabold uppercase px-2.5 py-0.5 rounded-lg bg-slate-800 text-slate-300 border border-slate-700">
            {note.fileType || 'PDF'}
          </span>
        </div>

        {/* Title */}
        <h3 className="text-lg font-extrabold text-white mb-2 group-hover:text-indigo-400 transition tracking-tight line-clamp-2">
          {note.title}
        </h3>

        {/* Tags */}
        {note.tags && note.tags.length > 0 && (
          <div className="flex flex-wrap gap-1.5 mb-4">
            {note.tags.map((tag, i) => (
              <span
                key={i}
                className="text-[10px] font-semibold text-slate-400 bg-slate-950/60 px-2 py-0.5 rounded-md border border-slate-800 flex items-center gap-1"
              >
                <Tag className="w-2.5 h-2.5 text-indigo-400" /> {tag}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Footer Info & Actions */}
      <div className="pt-4 border-t border-slate-800/80 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mt-2 min-w-0">
        {/* Uploader Details */}
        <div className="flex items-center gap-2 min-w-0">
          <button onClick={handleStar} disabled={starring} title={liked ? 'Remove star' : 'Star note'}
            className={`flex items-center gap-1 px-2 py-1 rounded-xl text-xs ${liked ? 'text-amber-300' : 'text-slate-400'}`}>
            <Star className={`w-4 h-4 ${liked ? 'fill-amber-400' : ''}`} /> {likes.length}
          </button>
          {note.uploadedBy && typeof note.uploadedBy === 'object' ? (
            <div className="flex w-full min-w-0 flex-wrap items-center gap-2 sm:w-auto sm:flex-nowrap">
              {note.uploadedBy.profilePic ? (
                <img src={getMediaUrl(note.uploadedBy.profilePic)} alt="" className="w-6 h-6 rounded-full object-cover border border-indigo-500/40" />
              ) : (
                <div className="w-6 h-6 rounded-full bg-indigo-600 text-white font-bold text-[10px] flex items-center justify-center">
                  {note.uploadedBy.name?.charAt(0)}
                </div>
              )}
              <span className="text-xs text-slate-300 font-semibold truncate max-w-28 sm:max-w-none">{note.uploadedBy.name}</span>
            </div>
          ) : (
            <span className="text-xs text-slate-400">Student Contributor</span>
          )}
        </div>

        {/* Bookmark & Download Buttons */}
        <div className="flex items-center gap-2">
          {isOwner && onDelete && (
            <button
              onClick={() => onDelete(note)}
              className="p-2 text-slate-400 hover:text-rose-400 rounded-xl hover:bg-rose-500/10 transition"
              title="Delete Note"
              aria-label={`Delete note: ${note.title}`}
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}

          <button
            onClick={handleBookmark}
            disabled={savingBookmark}
            className={`p-2 rounded-xl transition ${
              bookmarked ? 'text-indigo-400 bg-indigo-950 border border-indigo-800/60' : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
            }`}
            title={bookmarked ? 'Remove Bookmark' : 'Save Note'}
          >
            <Bookmark className={`w-4 h-4 ${bookmarked ? 'fill-indigo-400' : ''}`} />
          </button>

          <a href={`/api/notes/${note._id}/file`} target="_blank" rel="noopener noreferrer"
            className="px-2 py-1 text-xs text-indigo-300 hover:underline" title="Read note">
            Read
          </a>

          <button
            onClick={handleDownload}
            disabled={downloading}
            className="basis-full sm:basis-auto sm:ml-0 flex w-full sm:w-auto min-w-0 justify-center items-center gap-1.5 px-3 py-2.5 sm:py-2 bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white text-xs font-bold rounded-xl shadow-md shadow-indigo-600/30 transition transform hover:scale-[1.02]"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{downloading ? 'Downloading...' : `${downloads} Downloads`}</span>
          </button>
        </div>
      </div>
      {actionError && <p role="alert" className="mt-2 text-xs text-rose-300">{actionError}</p>}
      <button onClick={() => setShowComments((open) => !open)} className="mt-3 text-left text-xs font-semibold text-indigo-300" aria-expanded={showComments}>{showComments ? 'Hide discussion' : 'View discussion'}</button>
      {showComments && <CommentsPanel type="note" itemId={note._id} />}
    </div>
  );
}
