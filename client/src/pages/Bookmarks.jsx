import { useMemo, useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import API from '../services/api';
import ProjectCard from '../components/ProjectCard';
import NoteCard from '../components/NoteCard';
import { Bookmark, FolderGit2, FileText, Search, Sparkles, ArrowRight } from 'lucide-react';

export default function Bookmarks() {
  const [bookmarks, setBookmarks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filterType, setFilterType] = useState('all'); // 'all' | 'project' | 'note'
  const [searchQuery, setSearchQuery] = useState('');

  const fetchBookmarks = async () => {
    try {
      setLoading(true);
      setError('');
      const res = await API.get('/bookmarks');
      setBookmarks(res.data);
    } catch (err) {
      console.error('Error fetching bookmarks:', err);
      setError(err.response?.data?.message || 'Failed to load saved items.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchBookmarks();
  }, []);

  const validBookmarks = bookmarks.filter((b) => Boolean(b.itemId));
  const projectCount = validBookmarks.filter((b) => b.itemType === 'project').length;
  const noteCount = validBookmarks.filter((b) => b.itemType === 'note').length;
  const filteredBookmarks = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return validBookmarks.filter((bookmark) => {
      if (filterType !== 'all' && bookmark.itemType !== filterType) return false;
      if (!query) return true;
      const item = bookmark.itemId;
      const searchable = [
        item?.title,
        item?.description,
        item?.course,
        ...(Array.isArray(item?.techStack) ? item.techStack : []),
        ...(typeof item?.techStack === 'string' ? item.techStack.split(',') : []),
        ...(Array.isArray(item?.tags) ? item.tags : []),
      ].filter(Boolean).join(' ').toLowerCase();
      return searchable.includes(query);
    });
  }, [validBookmarks, filterType, searchQuery]);

  return (
    <main className="mx-auto max-w-7xl px-3 py-4 sm:px-6 sm:py-8 lg:px-8">
      <section className="relative mb-6 overflow-hidden rounded-3xl border border-line bg-surface/80 px-5 py-6 shadow-xl shadow-primary/5 sm:px-8 sm:py-8">
        <div className="pointer-events-none absolute -right-16 -top-20 h-52 w-52 rounded-full bg-primary/10 blur-3xl" />
        <div className="relative flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-primary/20 bg-primary/10 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.16em] text-primary-strong">
              <Sparkles className="h-3.5 w-3.5" />
              Personal Library
            </div>
            <h1 className="flex items-center gap-3 text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">
              <span className="flex h-11 w-11 items-center justify-center rounded-2xl border border-primary/20 bg-primary-soft text-primary-strong">
                <Bookmark className="h-6 w-6 fill-primary/20" />
              </span>
              Saved Collection
            </h1>
            <p className="mt-3 max-w-xl text-sm leading-6 text-muted">
              Your personal shortlist of useful projects and course material, ready whenever you need it.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:flex">
            <div className="min-w-28 rounded-2xl border border-line bg-canvas/70 px-4 py-3">
              <p className="text-xs font-semibold text-muted">Projects</p>
              <p className="mt-1 text-2xl font-extrabold text-ink">{projectCount}</p>
            </div>
            <div className="min-w-28 rounded-2xl border border-line bg-canvas/70 px-4 py-3">
              <p className="text-xs font-semibold text-muted">Study Notes</p>
              <p className="mt-1 text-2xl font-extrabold text-ink">{noteCount}</p>
            </div>
          </div>
        </div>
      </section>

      <section className="mb-5 flex flex-col gap-3 rounded-2xl border border-line bg-surface/60 p-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-canvas/80 p-1" aria-label="Filter saved items">
          {[
            ['all', 'All', validBookmarks.length],
            ['project', 'Projects', projectCount],
            ['note', 'Notes', noteCount],
          ].map(([value, label, count]) => (
            <button
              key={value}
              type="button"
              onClick={() => setFilterType(value)}
              aria-pressed={filterType === value}
              className={`flex min-h-10 items-center justify-center gap-1 rounded-lg px-2 text-xs font-bold transition sm:px-4 ${
                filterType === value
                  ? 'bg-primary text-on-primary shadow-md shadow-primary/20'
                  : 'text-muted hover:bg-panel hover:text-ink'
              }`}
            >
              {value === 'project' && <FolderGit2 className="h-3.5 w-3.5" />}
              {value === 'note' && <FileText className="h-3.5 w-3.5" />}
              <span>{label}</span>
              <span className="opacity-80">{count}</span>
            </button>
          ))}
        </div>
        <label className="relative block w-full sm:w-72">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <span className="sr-only">Search saved items</span>
          <input
            type="search"
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
            placeholder="Search your collection"
            className="input-field h-11 pl-10 pr-4"
          />
        </label>
      </section>

      {error && (
        <div role="alert" className="mb-5 rounded-2xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm font-semibold text-rose-500">
          {error}
          <button type="button" onClick={fetchBookmarks} className="ml-3 underline underline-offset-2">Try again</button>
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2].map((item) => (
            <div key={item} className="h-72 animate-pulse rounded-3xl border border-line bg-surface/70" />
          ))}
        </div>
      ) : filteredBookmarks.length === 0 ? (
        <section className="rounded-3xl border border-dashed border-line bg-surface/50 px-5 py-14 text-center sm:px-8">
          <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-3xl border border-primary/20 bg-primary-soft text-primary-strong">
            {searchQuery ? <Search className="h-7 w-7" /> : <Bookmark className="h-7 w-7" />}
          </div>
          <h2 className="text-xl font-extrabold text-ink">
            {searchQuery ? 'No matching saved items' : 'Build your saved collection'}
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-muted">
            {searchQuery
              ? 'Try a different title, course, tag, or technology.'
              : 'Bookmark standout projects and study notes so your most useful resources stay easy to find.'}
          </p>
          {!searchQuery && (
            <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
              <Link to="/explore" className="primary-button px-5 py-3 text-sm">
                Explore Projects <ArrowRight className="h-4 w-4" />
              </Link>
              <Link to="/notes" className="inline-flex items-center justify-center gap-2 rounded-xl border border-line bg-panel px-5 py-3 text-sm font-bold text-ink transition hover:border-primary/40">
                Browse Notes <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          )}
        </section>
      ) : (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {filteredBookmarks.map((bookmark) => {
            if (bookmark.itemType === 'project') {
              return (
                <ProjectCard
                  key={bookmark._id}
                  project={bookmark.itemId}
                  isBookmarked
                  onUpdate={fetchBookmarks}
                />
              );
            }
            return (
              <NoteCard
                key={bookmark._id}
                note={bookmark.itemId}
                isBookmarked
                onUpdate={fetchBookmarks}
              />
            );
          })}
        </div>
      )}
    </main>
  );
}
