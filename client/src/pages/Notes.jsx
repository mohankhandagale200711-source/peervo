import { useState, useEffect, useContext, useMemo } from 'react';
import API from '../services/api';
import { useDebouncedValue, usePagedResults } from '../hooks/usePagedResults';
import { useToast } from '../context/ToastContext';
import NoteCard from '../components/NoteCard';
import { AuthContext } from '../context/AuthContext';
import {
  Search,
  Upload,
  Sparkles,
  BookOpen,
  X,
  Download,
  Star,
  Bookmark,
  FileText,
  Layers,
  Loader2,
  RotateCcw,
} from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';

const COURSES = [
  'All',
  'Database Management Systems',
  'Data Structures & Algorithms',
  'Web Development',
  'Artificial Intelligence',
  'Computer Networks',
  'Operating Systems',
  'Software Engineering',
];

const FILE_TYPES = [
  { id: 'all', label: 'All formats' },
  { id: 'pdf', label: 'PDF' },
  { id: 'doc', label: 'Docs' },
  { id: 'image', label: 'Images' },
];

export default function Notes() {
  const { user } = useContext(AuthContext);
  const [searchParams, setSearchParams] = useSearchParams();
  const sharedNoteId = searchParams.get('note');
  const [bookmarkedIds, setBookmarkedIds] = useState(new Set());
  const [actionError, setActionError] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCourse, setSelectedCourse] = useState('All');
  const [selectedType, setSelectedType] = useState('all');
  const debouncedSearch = useDebouncedValue(searchQuery.trim());
  const { notify, confirm } = useToast();

  const results = usePagedResults(
    sharedNoteId ? `/notes/${encodeURIComponent(sharedNoteId)}` : '/notes/search',
    { q: debouncedSearch, course: selectedCourse === 'All' ? undefined : selectedCourse },
    { single: Boolean(sharedNoteId) }
  );
  const { items: notes, loading, error: loadError, hasMore, loadingMore, loadMore, retry } = results;

  const updateBookmark = (id, saved) => setBookmarkedIds((current) => {
    const next = new Set(current);
    if (saved) next.add(id.toString());
    else next.delete(id.toString());
    return next;
  });

  const clearSharedNote = () => {
    if (sharedNoteId) {
      const next = new URLSearchParams(searchParams);
      next.delete('note');
      next.delete('comments');
      setSearchParams(next, { replace: true });
    }
  };

  const resetFilters = () => {
    clearSharedNote();
    setSearchQuery('');
    setSelectedCourse('All');
    setSelectedType('all');
  };

  const hasActiveFilters = Boolean(searchQuery.trim() || selectedCourse !== 'All' || selectedType !== 'all' || sharedNoteId);

  const visibleNotes = useMemo(() => {
    if (selectedType === 'all') return notes;
    return notes.filter((n) => (n.fileType || 'pdf').toLowerCase() === selectedType);
  }, [notes, selectedType]);

  const liveStats = useMemo(() => {
    const totalDownloads = notes.reduce((sum, n) => sum + (Number(n.downloads) || 0), 0);
    const totalStars = notes.reduce((sum, n) => sum + (Array.isArray(n.likedBy) ? n.likedBy.length : 0), 0);
    const uniqueCourses = new Set(notes.map((n) => n.course).filter(Boolean)).size;
    return {
      count: notes.length,
      downloads: totalDownloads,
      stars: totalStars,
      courses: uniqueCourses,
    };
  }, [notes]);

  const handleDeleteNote = async (note) => {
    if (!await confirm(`Are you sure you want to delete "${note.title}"?`)) return;

    setActionError('');
    try {
      await API.delete(`/notes/${note._id}`);
      results.setItems((currentNotes) => currentNotes.filter((item) => item._id !== note._id));
      notify('Note deleted.');
    } catch (err) {
      setActionError(err.response?.data?.message || 'Could not delete this note.');
    }
  };

  useEffect(() => {
    if (!user) return;
    API.get('/bookmarks')
      .then((res) => {
        const ids = new Set(
          res.data
            .filter((b) => b.itemType === 'note' && b.itemId)
            .map((b) => (b.itemId._id || b.itemId).toString())
        );
        setBookmarkedIds(ids);
      })
      .catch(() => undefined);
  }, [user]);

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-5 sm:py-8 space-y-6 sm:space-y-8">
      {/* Hero Banner */}
      <section className="relative rounded-3xl overflow-hidden border border-line bg-gradient-to-br from-white via-surface to-primary-soft shadow-2xl">
        {/* Crisp top brand accent line */}
        <div className="h-1.5 w-full bg-gradient-to-r from-primary-strong via-primary to-cyan-500" />
        {/* Subtle decorative background */}
        <div className="absolute -top-24 -right-24 w-96 h-96 bg-primary/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -bottom-24 -left-16 w-80 h-80 bg-cyan-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute inset-0 bg-[linear-gradient(to_right,rgba(36,89,166,0.045)_1px,transparent_1px),linear-gradient(to_bottom,rgba(36,89,166,0.045)_1px,transparent_1px)] bg-[size:2.75rem_2.75rem] [mask-image:radial-gradient(ellipse_80%_75%_at_50%_0%,#000_65%,transparent_100%)] pointer-events-none" />

        <div className="relative z-10 p-6 sm:p-10 lg:p-12 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          {/* Copy & Actions */}
          <div className="lg:col-span-7 space-y-5">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-primary-soft border border-primary/25 text-primary-strong text-[11px] font-extrabold uppercase tracking-wider shadow-sm">
              <Sparkles className="w-3.5 h-3.5 text-primary" />
              <span>Academic Knowledge Library</span>
            </div>

            <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-ink leading-[1.12]">
              Course Notes &{' '}
              <span className="bg-gradient-to-r from-primary-strong via-primary to-cyan-600 bg-clip-text text-transparent">
                Exam Guides
              </span>
            </h1>

            <p className="text-sm sm:text-base text-muted leading-relaxed max-w-xl">
              Discover peer-shared lecture PDFs, revision sheets, and study documents organized by subject. Read instantly in browser or download for offline prep.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link
                to="/upload-note"
                className="inline-flex items-center gap-2 px-6 py-3 rounded-2xl bg-primary hover:bg-primary-strong text-on-primary font-bold text-sm shadow-lg transition-all hover:-translate-y-0.5"
              >
                <Upload className="w-4 h-4" />
                <span>Upload Study Material</span>
              </Link>
              <Link
                to="/bookmarks"
                className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-white hover:bg-panel border border-line text-ink font-bold text-sm shadow-sm transition"
              >
                <Bookmark className="w-4 h-4 text-primary" />
                <span>Saved Notes</span>
              </Link>
            </div>
          </div>

          {/* Live Library Snapshot */}
          <div className="lg:col-span-5 grid grid-cols-2 gap-3.5 sm:gap-4">
            <div className="rounded-2xl border border-line bg-white/95 backdrop-blur p-4 sm:p-5 shadow-sm hover:shadow-lg hover:border-primary/40 transition">
              <div className="flex items-center justify-between mb-3">
                <span className="text-[11px] font-bold uppercase tracking-wider text-muted">Resources</span>
                <span className="w-8 h-8 rounded-xl bg-indigo-50 border border-indigo-200/70 text-primary flex items-center justify-center">
                  <FileText className="w-4 h-4" />
                </span>
              </div>
              <p className="text-2xl sm:text-3xl font-black text-ink tracking-tight">{liveStats.count}</p>
              <p className="text-[11px] text-muted mt-1">Loaded study notes</p>
            </div>

            <div className="rounded-2xl border border-line bg-white/95 backdrop-blur p-4 sm:p-5 shadow-sm hover:shadow-lg hover:border-cyan-400/50 transition">
              <div className="flex items-center justify-between mb-3">
                <span className="text-[11px] font-bold uppercase tracking-wider text-muted">Subjects</span>
                <span className="w-8 h-8 rounded-xl bg-cyan-50 border border-cyan-200/80 text-cyan-600 flex items-center justify-center">
                  <Layers className="w-4 h-4" />
                </span>
              </div>
              <p className="text-2xl sm:text-3xl font-black text-ink tracking-tight">{liveStats.courses}</p>
              <p className="text-[11px] text-muted mt-1">Active course topics</p>
            </div>

            <div className="rounded-2xl border border-line bg-white/95 backdrop-blur p-4 sm:p-5 shadow-sm hover:shadow-lg hover:border-emerald-400/50 transition">
              <div className="flex items-center justify-between mb-3">
                <span className="text-[11px] font-bold uppercase tracking-wider text-muted">Downloads</span>
                <span className="w-8 h-8 rounded-xl bg-emerald-50 border border-emerald-200/80 text-emerald-600 flex items-center justify-center">
                  <Download className="w-4 h-4" />
                </span>
              </div>
              <p className="text-2xl sm:text-3xl font-black text-ink tracking-tight">{liveStats.downloads}</p>
              <p className="text-[11px] text-muted mt-1">Total copies saved</p>
            </div>

            <div className="rounded-2xl border border-line bg-white/95 backdrop-blur p-4 sm:p-5 shadow-sm hover:shadow-lg hover:border-amber-400/60 transition">
              <div className="flex items-center justify-between mb-3">
                <span className="text-[11px] font-bold uppercase tracking-wider text-muted">Stars</span>
                <span className="w-8 h-8 rounded-xl bg-amber-50 border border-amber-200/90 text-amber-600 flex items-center justify-center">
                  <Star className="w-4 h-4" />
                </span>
              </div>
              <p className="text-2xl sm:text-3xl font-black text-ink tracking-tight">{liveStats.stars}</p>
              <p className="text-[11px] text-muted mt-1">Peer endorsements</p>
            </div>
          </div>
        </div>
      </section>

      {/* Search & Filter Command Bar */}
      <section className="rounded-2xl sm:rounded-3xl border border-line bg-surface/80 backdrop-blur-xl p-4 sm:p-5 shadow-xl space-y-4">
        <div className="flex flex-col md:flex-row md:items-center gap-3">
          {/* Search Input */}
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-muted absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                clearSharedNote();
                setSearchQuery(e.target.value);
              }}
              placeholder="Search by title, subject, or tag (e.g. Normalization, 3NF, DSA)..."
              className="w-full pl-11 pr-10 py-3 bg-canvas/70 border border-line rounded-xl text-ink text-sm focus:outline-none focus:border-indigo-500 transition placeholder:text-muted"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="absolute right-3 top-1/2 -translate-y-1/2 p-1 rounded-lg text-muted hover:text-ink hover:bg-panel transition"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Format Segmented Control */}
          <div className="flex items-center gap-1 p-1 rounded-xl bg-canvas/70 border border-line overflow-x-auto scrollbar-none shrink-0">
            {FILE_TYPES.map((type) => (
              <button
                key={type.id}
                type="button"
                onClick={() => setSelectedType(type.id)}
                className={`px-3 py-2 rounded-lg text-xs font-bold whitespace-nowrap transition ${
                  selectedType === type.id
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'text-muted hover:text-ink hover:bg-panel'
                }`}
              >
                {type.label}
              </button>
            ))}
          </div>
        </div>

        {/* Course Chips */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
          {COURSES.map((course) => (
            <button
              key={course}
              type="button"
              onClick={() => {
                clearSharedNote();
                setSelectedCourse(course);
              }}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition border ${
                selectedCourse === course
                  ? 'bg-gradient-to-r from-indigo-600 to-purple-600 text-white border-indigo-500/80 shadow-md shadow-indigo-600/20'
                  : 'bg-canvas/50 text-muted border-line hover:text-ink hover:border-indigo-500/40 hover:bg-panel'
              }`}
            >
              {course}
            </button>
          ))}
        </div>

        {/* Status Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-line/70 text-xs">
          <span className="text-muted font-medium">
            {loading
              ? 'Searching study library…'
              : `Showing ${visibleNotes.length} ${visibleNotes.length === 1 ? 'note' : 'notes'}${selectedCourse !== 'All' ? ` in ${selectedCourse}` : ''}`}
          </span>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1.5 font-semibold text-primary-strong hover:underline"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset filters</span>
            </button>
          )}
        </div>
      </section>

      {/* Shared Note Notice */}
      {sharedNoteId && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-indigo-500/30 bg-indigo-500/10 px-4 py-3 text-xs sm:text-sm">
          <span className="font-medium text-ink">Viewing a shared course note link.</span>
          <button
            type="button"
            onClick={clearSharedNote}
            className="font-bold text-primary-strong hover:underline"
          >
            Show all notes
          </button>
        </div>
      )}

      {/* Action Error Alert */}
      {actionError && (
        <div role="alert" className="rounded-2xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-300 font-medium">
          {actionError}
        </div>
      )}

      {/* Notes Content */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 sm:gap-6">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <div
              key={i}
              className="rounded-3xl border border-line bg-surface/60 p-6 space-y-4 animate-pulse"
            >
              <div className="flex items-center justify-between">
                <div className="h-6 w-36 rounded-full bg-panel" />
                <div className="h-5 w-14 rounded-lg bg-panel" />
              </div>
              <div className="space-y-2">
                <div className="h-5 w-full rounded-lg bg-panel" />
                <div className="h-5 w-2/3 rounded-lg bg-panel" />
              </div>
              <div className="flex gap-2">
                <div className="h-5 w-16 rounded-md bg-panel" />
                <div className="h-5 w-20 rounded-md bg-panel" />
              </div>
              <div className="pt-4 border-t border-line/60 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="h-7 w-7 rounded-full bg-panel" />
                  <div className="h-4 w-24 rounded bg-panel" />
                </div>
                <div className="h-9 w-28 rounded-xl bg-panel" />
              </div>
            </div>
          ))}
        </div>
      ) : loadError && notes.length === 0 ? (
        <div role="alert" className="py-16 px-4 text-center rounded-3xl border border-rose-500/30 bg-rose-500/5">
          <p className="text-sm font-semibold text-rose-400">{loadError}</p>
          <button
            type="button"
            onClick={retry}
            className="mt-4 inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold transition"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Try again</span>
          </button>
        </div>
      ) : visibleNotes.length === 0 ? (
        <div className="py-20 px-6 text-center bg-surface/50 border border-line rounded-3xl">
          <div className="w-16 h-16 rounded-2xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center mx-auto mb-4 text-indigo-400">
            <BookOpen className="w-8 h-8" />
          </div>
          <h3 className="text-xl font-extrabold text-ink">No Course Notes Found</h3>
          <p className="text-sm text-muted mt-1.5 max-w-md mx-auto">
            {hasActiveFilters
              ? 'No study materials match your current search or filter selection.'
              : 'Be the first student to upload notes and help your peers prepare for exams!'}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 mt-6">
            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="px-5 py-2.5 rounded-xl bg-panel hover:bg-canvas border border-line text-ink text-xs font-bold transition"
              >
                Reset Filters
              </button>
            )}
            <Link
              to="/upload-note"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white text-xs font-bold shadow-lg shadow-indigo-600/25 transition"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Upload Study Material</span>
            </Link>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 sm:gap-6">
          {visibleNotes.map((note) => (
            <NoteCard
              key={note._id}
              note={note}
              isBookmarked={bookmarkedIds.has(note._id?.toString())}
              onBookmarkChange={updateBookmark}
              onDelete={handleDeleteNote}
            />
          ))}
        </div>
      )}

      {/* Pagination */}
      {hasMore && !sharedNoteId && (
        <div className="text-center pt-2">
          {loadError && <p role="alert" className="text-xs text-rose-400 mb-3">{loadError}</p>}
          <button
            type="button"
            onClick={loadError ? retry : loadMore}
            disabled={loadingMore}
            className="inline-flex items-center gap-2 rounded-2xl bg-indigo-600 hover:bg-indigo-500 px-6 py-3 text-sm font-bold text-white shadow-lg shadow-indigo-600/25 transition disabled:opacity-50"
          >
            {loadingMore && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>{loadingMore ? 'Loading more…' : loadError ? 'Retry loading' : 'Load more notes'}</span>
          </button>
        </div>
      )}
    </div>
  );
}
