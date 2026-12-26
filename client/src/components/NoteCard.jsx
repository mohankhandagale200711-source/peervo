import { useState, useContext, useEffect, useRef } from 'react';
import {
  Download,
  Bookmark,
  Tag,
  Trash2,
  Star,
  FileText,
  Image as ImageIcon,
  FileSpreadsheet,
  ExternalLink,
  MessageSquare,
  Calendar,
  Loader2,
} from 'lucide-react';
import { AuthContext } from '../context/AuthContext';
import API from '../services/api';
import { getMediaUrl } from '../utils/urlHelper';
import { useLocation } from 'react-router-dom';
import CommentsPanel from './CommentsPanel';
import { useToast } from '../context/ToastContext';

const FILE_TYPE_META = {
  pdf: {
    label: 'PDF',
    accent: 'from-rose-500 to-orange-500',
    badge: 'bg-rose-500/10 text-rose-400 border-rose-500/25',
    Icon: FileText,
  },
  doc: {
    label: 'DOC',
    accent: 'from-blue-500 to-cyan-500',
    badge: 'bg-blue-500/10 text-blue-400 border-blue-500/25',
    Icon: FileSpreadsheet,
  },
  image: {
    label: 'IMG',
    accent: 'from-emerald-500 to-teal-500',
    badge: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/25',
    Icon: ImageIcon,
  },
};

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

  const fileKey = (note.fileType || 'pdf').toLowerCase();
  const meta = FILE_TYPE_META[fileKey] || FILE_TYPE_META.pdf;
  const TypeIcon = meta.Icon;

  const formattedDate = note.createdAt
    ? new Date(note.createdAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
    : null;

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

  const tags = Array.isArray(note.tags) ? note.tags.filter(Boolean) : [];
  const visibleTags = tags.slice(0, 4);
  const extraTagCount = tags.length - visibleTags.length;

  return (
    <article className="relative bg-surface/85 backdrop-blur-xl border border-line hover:border-indigo-500/45 rounded-3xl shadow-xl hover:shadow-2xl hover:shadow-indigo-500/10 transition-all duration-300 hover:-translate-y-1 flex flex-col justify-between group min-w-0 overflow-hidden">
      {/* Subtle Top Accent Bar */}
      <div className={`h-1 w-full bg-gradient-to-r ${meta.accent} opacity-75 group-hover:opacity-100 transition`} />

      <div className="p-5 sm:p-6 flex-1 flex flex-col">
        {/* Top Row: Course Pill & File Type Badge */}
        <div className="flex items-center justify-between gap-2 mb-3.5">
          <span
            title={note.course}
            className="text-[11px] font-bold tracking-wide px-3 py-1 rounded-full bg-indigo-500/10 text-primary-strong border border-indigo-500/25 truncate max-w-[75%]"
          >
            {note.course}
          </span>
          <span className={`inline-flex items-center gap-1 text-[10px] font-extrabold uppercase px-2.5 py-1 rounded-lg border shrink-0 ${meta.badge}`}>
            <TypeIcon className="w-3 h-3" />
            {meta.label}
          </span>
        </div>

        {/* Title */}
        <h3 className="text-base sm:text-lg font-extrabold text-ink mb-2.5 group-hover:text-primary-strong transition leading-snug tracking-tight line-clamp-2">
          {note.title}
        </h3>

        {/* Tags */}
        {visibleTags.length > 0 && (
          <div className="flex flex-wrap gap-1.5 mb-4">
            {visibleTags.map((tag, i) => (
              <span
                key={i}
                className="text-[10px] font-semibold text-muted bg-canvas/70 px-2.5 py-0.5 rounded-full border border-line inline-flex items-center gap-1"
              >
                <Tag className="w-2.5 h-2.5 text-primary-strong" />
                {tag}
              </span>
            ))}
            {extraTagCount > 0 && (
              <span className="text-[10px] font-semibold text-muted bg-panel px-2 py-0.5 rounded-full border border-line">
                +{extraTagCount} more
              </span>
            )}
          </div>
        )}

        {/* Metadata Bar */}
        <div className="mt-auto pt-4 border-t border-line/70 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            {note.uploadedBy && typeof note.uploadedBy === 'object' ? (
              <>
                {note.uploadedBy.profilePic ? (
                  <img
                    src={getMediaUrl(note.uploadedBy.profilePic)}
                    alt=""
                    className="w-8 h-8 rounded-full object-cover border border-indigo-500/40 shrink-0"
                    onError={(e) => { e.currentTarget.style.display = 'none'; }}
                  />
                ) : (
                  <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-indigo-600 to-purple-600 text-white font-bold text-xs flex items-center justify-center shrink-0">
                    {note.uploadedBy.name?.charAt(0) || 'S'}
                  </div>
                )}
                <div className="min-w-0">
                  <p className="text-xs font-bold text-ink truncate">{note.uploadedBy.name}</p>
                  {formattedDate && (
                    <p className="text-[10px] text-muted flex items-center gap-1">
                      <Calendar className="w-2.5 h-2.5" />
                      {formattedDate}
                    </p>
                  )}
                </div>
              </>
            ) : (
              <span className="text-xs text-muted font-medium">Student Contributor</span>
            )}
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={handleStar}
              disabled={starring}
              title={liked ? 'Remove star' : 'Star note'}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-bold border transition ${
                liked
                  ? 'bg-amber-500/15 text-amber-400 border-amber-500/30'
                  : 'bg-canvas/50 text-muted border-line hover:text-ink hover:bg-panel'
              }`}
            >
              <Star className={`w-3.5 h-3.5 ${liked ? 'fill-amber-400' : ''}`} />
              <span>{likes.length}</span>
            </button>

            <button
              type="button"
              onClick={handleBookmark}
              disabled={savingBookmark}
              className={`p-1.5 rounded-xl border transition ${
                bookmarked
                  ? 'text-primary-strong bg-indigo-500/15 border-indigo-500/30'
                  : 'bg-canvas/50 text-muted border-line hover:text-ink hover:bg-panel'
              }`}
              title={bookmarked ? 'Remove Bookmark' : 'Save Note'}
              aria-label={bookmarked ? 'Remove bookmark' : 'Save note'}
            >
              <Bookmark className={`w-3.5 h-3.5 ${bookmarked ? 'fill-indigo-400' : ''}`} />
            </button>

            {isOwner && onDelete && (
              <button
                type="button"
                onClick={() => onDelete(note)}
                className="p-1.5 rounded-xl border border-line bg-canvas/50 text-muted hover:text-rose-400 hover:border-rose-500/30 hover:bg-rose-500/10 transition"
                title="Delete Note"
                aria-label={`Delete note: ${note.title}`}
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Action Row */}
        <div className="flex items-center gap-2 mt-3.5">
          <a
            href={`/api/notes/${note._id}/file`}
            target="_blank"
            rel="noopener noreferrer"
            title="Read note in new tab"
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-line bg-canvas/60 hover:bg-panel text-ink text-xs font-bold transition"
          >
            <ExternalLink className="w-3.5 h-3.5 text-primary-strong" />
            <span>Read</span>
          </a>

          <button
            type="button"
            onClick={handleDownload}
            disabled={downloading}
            className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white text-xs font-bold rounded-xl shadow-md shadow-indigo-600/25 transition disabled:opacity-60"
          >
            {downloading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
            <span>{downloading ? 'Downloading…' : `Download (${downloads})`}</span>
          </button>
        </div>

        {actionError && (
          <p role="alert" className="mt-2.5 text-xs font-medium text-rose-400">
            {actionError}
          </p>
        )}

        {/* Discussion Toggle */}
        <button
          type="button"
          onClick={() => setShowComments((open) => !open)}
          aria-expanded={showComments}
          className="mt-3 pt-2.5 border-t border-line/50 inline-flex items-center gap-1.5 text-xs font-semibold text-muted hover:text-primary-strong transition"
        >
          <MessageSquare className="w-3.5 h-3.5" />
          <span>{showComments ? 'Hide discussion' : 'View discussion'}</span>
        </button>

        {showComments && <CommentsPanel type="note" itemId={note._id} />}
      </div>
    </article>
  );
}
