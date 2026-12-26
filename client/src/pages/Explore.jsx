import { useState, useEffect, useContext } from 'react';
import API from '../services/api';
import { useDebouncedValue, usePagedResults } from '../hooks/usePagedResults';
import { useCampusStats } from '../hooks/useCampusStats';
import { useToast } from '../context/ToastContext';
import ProjectCard from '../components/ProjectCard';
import ProfileCard from '../components/ProfileCard';
import ExploreHero from '../components/ExploreHero';
import { AuthContext } from '../context/AuthContext';
import { Search, Flame, Users, FolderGit2, X, SlidersHorizontal, SearchX } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { isValidHttpUrl, validateFile, validateRequiredText } from '../utils/validation';

export default function Explore() {
  const { user } = useContext(AuthContext);
  const [searchParams, setSearchParams] = useSearchParams();
  const sharedProjectId = searchParams.get('project');
  const [activeTab, setActiveTab] = useState('projects'); // 'projects' | 'students'
  const [searchQuery, setSearchQuery] = useState('');
  const [sortByTrending, setSortByTrending] = useState(false);
  const debouncedSearch = useDebouncedValue(searchQuery.trim());
  const stats = useCampusStats();
  const { notify, confirm } = useToast();
  const single = activeTab === 'projects' && Boolean(sharedProjectId);
  const url = single ? `/projects/${encodeURIComponent(sharedProjectId)}` : activeTab === 'projects' ? '/projects' : '/users/search';
  const params = activeTab === 'projects'
    ? { search: debouncedSearch, sort: sortByTrending ? 'trending' : undefined }
    : { query: debouncedSearch };
  const results = usePagedResults(url, params, { single, paginate: activeTab === 'projects' });
  const { items, loading, error: loadError, hasMore, loadingMore, loadMore, retry } = results;
  const projects = activeTab === 'projects' ? items : [];
  const students = activeTab === 'students' ? items : [];

  // New Project Modal state
  const [showProjectModal, setShowProjectModal] = useState(false);
  const [newProject, setNewProject] = useState({
    title: '',
    description: '',
    techStack: '',
    githubLink: '',
    liveLink: '',
  });
  const [screenshotFile, setScreenshotFile] = useState(null);
  const [modalSubmitting, setModalSubmitting] = useState(false);
  const [modalError, setModalError] = useState('');
  const [bookmarkedIds, setBookmarkedIds] = useState(new Set());
  const updateBookmark = (id, saved) => setBookmarkedIds((current) => {
    const next = new Set(current);
    if (saved) next.add(id.toString());
    else next.delete(id.toString());
    return next;
  });

  useEffect(() => {
    if (sharedProjectId) setActiveTab('projects');
  }, [sharedProjectId]);

  useEffect(() => {
    if (!user) return;
    API.get('/bookmarks')
      .then((res) => {
        const ids = new Set(
          res.data
            .filter((b) => b.itemType === 'project' && b.itemId)
            .map((b) => (b.itemId._id || b.itemId).toString())
        );
        setBookmarkedIds(ids);
      })
      .catch(() => undefined);
  }, [user]);

  const clearSharedProject = () => {
    if (sharedProjectId) {
      const next = new URLSearchParams(searchParams);
      next.delete('project');
      next.delete('comments');
      setSearchParams(next, { replace: true });
    }
  };

  const handleCreateProject = async (e) => {
    e.preventDefault();
    setModalError('');
    const titleError = validateRequiredText(newProject.title, 'Project title', 160);
    if (titleError) return setModalError(titleError);
    const descriptionError = validateRequiredText(newProject.description, 'Description', 3000);
    if (descriptionError) return setModalError(descriptionError);
    if (!isValidHttpUrl(newProject.githubLink)) return setModalError('GitHub link must start with http:// or https://.');
    if (!isValidHttpUrl(newProject.liveLink)) return setModalError('Live demo link must start with http:// or https://.');
    if (screenshotFile) {
      const fileError = validateFile(screenshotFile, {
        maxBytes: 10 * 1024 * 1024,
        allowedExtensions: ['png', 'jpg', 'jpeg', 'webp'],
      });
      if (fileError) return setModalError(fileError);
    }
    setModalSubmitting(true);
    try {
      const formData = new FormData();
      formData.append('title', newProject.title);
      formData.append('description', newProject.description);
      formData.append('techStack', newProject.techStack);
      formData.append('githubLink', newProject.githubLink);
      formData.append('liveLink', newProject.liveLink);
      if (screenshotFile) {
        formData.append('screenshot', screenshotFile);
      }

      const res = await API.post('/projects', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });

      setActiveTab('projects');
      setSearchQuery('');
      setSearchParams({ project: res.data._id });
      notify('Project published.');
      setShowProjectModal(false);
      setNewProject({ title: '', description: '', techStack: '', githubLink: '', liveLink: '' });
      setScreenshotFile(null);
    } catch (err) {
      console.error('Error creating project:', err);
      setModalError(err.response?.data?.message || 'Failed to publish project. Please try again.');
    } finally {
      setModalSubmitting(false);
    }
  };

  const handleDeleteProject = async (projectId) => {
    if (!await confirm('Are you sure you want to delete this project?')) return;
    try {
      await API.delete(`/projects/${projectId}`);
      results.setItems((items) => items.filter((p) => p._id !== projectId));
      notify('Project deleted.');
    } catch (err) {
      notify(err.response?.data?.message || 'Could not delete project.', 'error');
    }
  };

  return (
    <div className="mx-auto max-w-[1600px] space-y-6 px-4 py-6 text-ink sm:px-6 sm:py-8 lg:px-8 xl:px-10">
      <ExploreHero canShare={Boolean(user)} onShare={() => setShowProjectModal(true)} />

      <section aria-label="Explore controls" className="flex flex-col gap-3 rounded-2xl border border-[#B5CDE9] bg-[#E4F0FF] p-2 shadow-[0_3px_10px_rgba(40,86,146,0.05)] lg:flex-row lg:items-center lg:justify-between">
        <div className="inline-flex w-fit items-center gap-1 rounded-xl bg-[#D4E5FA] p-1">
          {[
            { key: 'projects', label: 'Projects', icon: FolderGit2 },
            { key: 'students', label: 'Students', icon: Users },
          ].map(({ key, label, icon: Icon }) => (
            <button key={key} aria-pressed={activeTab === key}
              onClick={() => { if (key !== activeTab) { clearSharedProject(); setSearchQuery(''); } setActiveTab(key); }}
              className={'inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary ' +
                (activeTab === key ? 'bg-[#F8FBFF] text-primary-strong shadow-sm' : 'text-muted hover:bg-surface hover:text-ink')}>
              <Icon className="h-4 w-4" /> {label}
              {stats?.[key] != null && <span className={'rounded-full px-2 py-0.5 text-xs ' + (activeTab === key ? 'bg-primary-soft text-primary-strong' : 'bg-panel/70 text-muted')}>{stats[key].toLocaleString()}</span>}
            </button>
          ))}
        </div>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center lg:w-[48%]">
          <label className="relative block min-w-0 flex-1">
            <span className="sr-only">{activeTab === 'projects' ? 'Search projects' : 'Search students'}</span>
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <input type="search" value={searchQuery}
              onChange={(event) => { clearSharedProject(); setSearchQuery(event.target.value); }}
              placeholder={activeTab === 'projects' ? 'Search projects by title or technology' : 'Search students by name or skill'}
              className="w-full rounded-xl border border-[#B6CDE9] bg-[#F6FAFF] py-2.5 pl-10 pr-4 text-sm text-ink outline-none transition placeholder:text-[#60738E] focus:border-primary focus:ring-2 focus:ring-primary/20" />
          </label>
          {activeTab === 'projects' && <button onClick={() => setSortByTrending(!sortByTrending)} aria-pressed={sortByTrending}
            className={'inline-flex items-center justify-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-semibold transition ' +
              (sortByTrending ? 'border-primary/30 bg-primary text-on-primary' : 'border-[#B6CDE9] bg-[#F0F7FF] text-primary-strong hover:bg-[#D4E5FA]')}>
            <Flame className="h-4 w-4" /> Trending
          </button>}
        </div>
      </section>

      <div id="explore-results" className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-ink">{activeTab === 'projects' ? (sortByTrending && !single ? 'Trending projects' : 'Community projects') : 'Student directory'}</h2>
          {!loading && !loadError && <p className="mt-1 text-sm text-muted">{items.length} {activeTab === 'projects' ? 'projects' : 'students'} shown</p>}
        </div>
        {sharedProjectId && activeTab === 'projects' && <button onClick={clearSharedProject}
          className="inline-flex items-center gap-2 rounded-xl border border-line bg-surface px-3 py-2 text-sm font-semibold text-primary-strong">
          <SlidersHorizontal className="h-4 w-4" /> Show all projects
        </button>}
      </div>

      {loading && <div role="status" className="rounded-2xl border border-line bg-surface p-10 text-center text-sm text-muted">Loading {activeTab}…</div>}
      {!loading && loadError && items.length === 0 && <div role="alert" className="rounded-2xl border border-rose-500/30 bg-surface p-8 text-center text-rose-600">
        <p>{loadError}</p><button onClick={retry} className="mt-3 text-sm font-semibold underline">Try again</button>
      </div>}
      {!loading && !loadError && items.length === 0 && <div className="rounded-2xl border border-dashed border-line bg-surface/70 p-10 text-center text-muted">
        <SearchX className="mx-auto mb-3 h-7 w-7 text-primary-strong" />
        <p className="font-semibold text-ink">No {activeTab} found</p>
        <p className="mt-1 text-sm">Try a different search or clear your filters.</p>
        {(searchQuery || sortByTrending) && <button onClick={() => { setSearchQuery(''); setSortByTrending(false); }} className="mt-3 text-sm font-semibold text-primary-strong hover:underline">Clear filters</button>}
      </div>}
      {!loading && activeTab === 'projects' && projects.length > 0 &&
        <div className={single ? 'grid max-w-3xl grid-cols-1 gap-5' : 'grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3'}>
          {projects.map((project) => <ProjectCard key={project._id} project={project}
            isBookmarked={bookmarkedIds.has(project._id?.toString())}
            onBookmarkChange={updateBookmark} onDelete={handleDeleteProject} />)}
        </div>}
      {!loading && activeTab === 'students' && students.length > 0 &&
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">{students.map((student) => <ProfileCard key={student._id} student={student} variant="directory" />)}</div>}

      {hasMore && !single && <div className="text-center">
        {loadError && <p role="alert" className="text-rose-600">{loadError}</p>}
        <button onClick={loadError ? retry : loadMore} disabled={loadingMore} className="rounded-xl border border-line bg-surface px-5 py-2.5 text-sm font-semibold text-primary-strong shadow-sm hover:bg-panel disabled:opacity-50">
          {loadingMore ? 'Loading…' : loadError ? 'Retry' : 'Load more'}
        </button>
      </div>}
      {/* Modal: Create Project Showcase */}
      {showProjectModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-start sm:items-center justify-center overflow-y-auto p-2 sm:p-4">
          <div role="dialog" aria-modal="true" aria-labelledby="share-project-title" className="bg-surface border border-line w-full max-w-lg max-h-[calc(100dvh-1rem)] overflow-y-auto rounded-2xl sm:rounded-3xl p-4 sm:p-8 shadow-2xl relative">
            <button
              onClick={() => setShowProjectModal(false)}
              aria-label="Close dialog"
              className="absolute top-5 right-5 text-muted hover:text-ink p-1 rounded-lg hover:bg-panel"
            >
              <X className="w-5 h-5" />
            </button>

            <h3 id="share-project-title" className="text-xl font-bold text-ink mb-1">Share a project</h3>
            <p className="text-sm text-muted mb-6">Add your project details and links.</p>

            {modalError && (
              <div className="mb-4 p-3 bg-rose-500/10 border border-rose-500/30 rounded-xl text-rose-600 text-xs font-medium">
                {modalError}
              </div>
            )}

            <form noValidate onSubmit={handleCreateProject} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-ink uppercase mb-1">
                  Project Title *
                </label>
                <input
                  type="text"
                  required
                  value={newProject.title}
                  onChange={(e) => setNewProject({ ...newProject, title: e.target.value })}
                  placeholder="e.g. Weather Dashboard App"
                  className="w-full px-4 py-2.5 bg-panel border border-line rounded-xl text-ink text-sm focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-ink uppercase mb-1">
                  Description *
                </label>
                <textarea
                  required
                  rows={3}
                  value={newProject.description}
                  onChange={(e) => setNewProject({ ...newProject, description: e.target.value })}
                  placeholder="Briefly describe what your app does..."
                  className="w-full px-4 py-2.5 bg-panel border border-line rounded-xl text-ink text-sm focus:outline-none focus:border-indigo-500"
                ></textarea>
              </div>

              <div>
                <label className="block text-xs font-bold text-ink uppercase mb-1">
                  Tech Stack (comma separated)
                </label>
                <input
                  type="text"
                  value={newProject.techStack}
                  onChange={(e) => setNewProject({ ...newProject, techStack: e.target.value })}
                  placeholder="React, Node.js, Socket.IO, MongoDB"
                  className="w-full px-4 py-2.5 bg-panel border border-line rounded-xl text-ink text-sm focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-ink uppercase mb-1">
                    GitHub Repo Link
                  </label>
                  <input
                    type="url"
                    value={newProject.githubLink}
                    onChange={(e) => setNewProject({ ...newProject, githubLink: e.target.value })}
                    placeholder="https://github.com/user/repo"
                    className="w-full px-4 py-2.5 bg-panel border border-line rounded-xl text-ink text-sm focus:outline-none focus:border-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-ink uppercase mb-1">
                    Live Demo Link
                  </label>
                  <input
                    type="url"
                    value={newProject.liveLink}
                    onChange={(e) => setNewProject({ ...newProject, liveLink: e.target.value })}
                    placeholder="https://myproject.vercel.app"
                    className="w-full px-4 py-2.5 bg-panel border border-line rounded-xl text-ink text-sm focus:outline-none focus:border-indigo-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-ink uppercase mb-1">
                  Screenshot Image (optional)
                </label>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => setScreenshotFile(e.target.files[0])}
                  className="w-full text-xs text-muted file:mr-4 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-indigo-600 file:text-white hover:file:bg-indigo-500"
                />
              </div>

              <button
                type="submit"
                disabled={modalSubmitting}
                className="w-full py-3 bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white font-bold rounded-xl shadow-lg shadow-indigo-600/30 transition mt-2"
              >
                {modalSubmitting ? 'Publishing...' : 'Publish Project'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
