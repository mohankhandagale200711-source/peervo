import { useState, useContext, useEffect, useRef } from 'react';
import { Star, Bookmark, ExternalLink, Github, Code2, Trash2, Sparkles } from 'lucide-react';
import { AuthContext } from '../context/AuthContext';
import API from '../services/api';
import { Link, useLocation } from 'react-router-dom';
import { getMediaUrl } from '../utils/urlHelper';
import CommentsPanel from './CommentsPanel';
import { useToast } from '../context/ToastContext';

export default function ProjectCard({ project, onUpdate, onBookmarkChange, isBookmarked: initialBookmarked = false, onDelete }) {
  const { user } = useContext(AuthContext);
  const { notify } = useToast();
  const location = useLocation();
  const [showComments, setShowComments] = useState(false);
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    if (params.get('comments') === '1' && params.get('project') === project._id?.toString()) setShowComments(true);
  }, [location.key, location.search, project._id]);
  const [likes, setLikes] = useState(project.likedBy || []);
  const liked = Boolean(user?._id && likes.some((id) => (id?._id || id)?.toString() === user._id.toString()));
  const starCount = likes.length;
  const [bookmarked, setBookmarked] = useState(initialBookmarked);
  const bookmarkPending = useRef(false);
  const [savingBookmark, setSavingBookmark] = useState(false);
  const [starring, setStarring] = useState(false);
  const [actionError, setActionError] = useState('');

  useEffect(() => {
    setBookmarked(initialBookmarked);
  }, [initialBookmarked]);
  useEffect(() => setLikes(project.likedBy || []), [project.likedBy]);

  const handleStar = async () => {
    if (!user || starring) return;
    setStarring(true);
    setActionError('');
    try {
      const res = await API.put(`/projects/${project._id}/star`);
      setLikes(res.data.likedBy || []);
      notify('Star updated.');
      if (onUpdate) onUpdate(res.data);
    } catch (err) {
      setActionError(err.response?.data?.message || 'Could not update the star.');
    } finally {
      setStarring(false);
    }
  };

  const handleBookmark = async () => {
    if (!user || bookmarkPending.current) return;
    bookmarkPending.current = true;
    setSavingBookmark(true);
    setActionError('');
    try {
      if (bookmarked) {
        await API.delete(`/bookmarks/${project._id}`);
        setBookmarked(false);
        onBookmarkChange?.(project._id, false);
      } else {
        await API.post('/bookmarks', { itemType: 'project', itemId: project._id });
        setBookmarked(true);
        onBookmarkChange?.(project._id, true);
      }
      if (onUpdate) onUpdate();
      notify(bookmarked ? 'Bookmark removed.' : 'Project bookmarked.');
    } catch (err) {
      if (err.response?.status === 400 && err.response?.data?.message?.includes('already bookmarked')) {
        setBookmarked(true);
        onBookmarkChange?.(project._id, true);
        return;
      }
      setActionError(err.response?.data?.message || 'Could not update the bookmark.');
    } finally {
      bookmarkPending.current = false;
      setSavingBookmark(false);
    }
  };

  const isOwner = Boolean(
    user &&
    project.owner &&
    (project.owner._id || project.owner)?.toString() === user._id?.toString()
  );

  return (
    <div className="bg-surface/80 backdrop-blur-xl border border-line/80 hover:border-indigo-500/40 rounded-3xl overflow-hidden shadow-2xl transition-all duration-300 hover:-translate-y-1 hover:shadow-indigo-500/10 flex flex-col group">
      {/* Screenshot / Header Banner */}
      {project.screenshot ? (
        <div className="relative h-48 overflow-hidden bg-canvas">
          <img
            src={getMediaUrl(project.screenshot)}
            alt={project.title}
            className="w-full h-full object-cover group-hover:scale-105 transition duration-500"
            onError={(e) => {
              e.currentTarget.style.display = 'none';
            }}
          />
          <div className="absolute inset-0 bg-gradient-to-t from-surface via-transparent to-transparent opacity-90"></div>
        </div>
      ) : (
        <div className="h-32 bg-gradient-to-br from-indigo-950/80 via-surface to-purple-950/60 p-6 flex items-center justify-between border-b border-line/80 relative overflow-hidden">
          <div className="absolute -right-6 -bottom-6 w-24 h-24 bg-indigo-500/10 rounded-full blur-xl pointer-events-none"></div>
          <Code2 className="w-10 h-10 text-primary-strong opacity-70" />
          <span className="text-[10px] font-extrabold tracking-widest text-primary-strong uppercase bg-indigo-950/90 px-3 py-1 rounded-full border border-indigo-800/60 shadow-inner flex items-center gap-1">
            <Sparkles className="w-3 h-3 text-primary-strong" /> Project Showcase
          </span>
        </div>
      )}

      <div className="p-6 flex-1 flex flex-col justify-between">
        <div>
          {/* Owner Details */}
          {project.owner && typeof project.owner === 'object' && (
            <div className="flex items-center gap-2 mb-3">
              <Link to={`/profile/${project.owner._id}`} className="flex items-center gap-2 group/owner">
                {project.owner.profilePic ? (
                  <img src={getMediaUrl(project.owner.profilePic)} alt="" className="w-6 h-6 rounded-full object-cover border border-indigo-500/40" />
                ) : (
                  <div className="w-6 h-6 rounded-full bg-indigo-600 text-white font-bold text-[10px] flex items-center justify-center">
                    {project.owner.name?.charAt(0)}
                  </div>
                )}
                <span className="text-xs text-ink font-semibold group-hover/owner:text-primary-strong transition">
                  {project.owner.name}
                </span>
              </Link>
            </div>
          )}

          <h3 className="text-lg font-extrabold text-ink mb-2 group-hover:text-primary-strong transition tracking-tight">
            {project.title}
          </h3>

          <p className="text-xs text-ink leading-relaxed line-clamp-3 mb-4">
            {project.description}
          </p>

          {/* Tech Stack Badges */}
          {project.techStack && project.techStack.length > 0 && (
            <div className="flex flex-wrap gap-1.5 mb-4">
              {project.techStack.map((tech, i) => (
                <span
                  key={i}
                  className="text-[11px] font-bold px-2.5 py-0.5 rounded-lg bg-indigo-950/60 text-primary-strong border border-indigo-800/40"
                >
                  {tech}
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="pt-4 border-t border-line/80 flex items-center justify-between">
          <div className="flex items-center gap-2">
            {project.githubLink && (
              <a
                href={project.githubLink}
                target="_blank"
                rel="noreferrer"
                className="p-2 rounded-xl bg-panel/80 text-ink hover:text-ink hover:bg-line transition shadow-sm"
                title="GitHub Repo"
              >
                <Github className="w-4 h-4" />
              </a>
            )}
            {project.liveLink && (
              <a
                href={project.liveLink}
                target="_blank"
                rel="noreferrer"
                className="p-2 rounded-xl bg-indigo-950/80 text-primary-strong hover:text-white hover:bg-indigo-600 transition shadow-sm"
                title="Live Demo"
              >
                <ExternalLink className="w-4 h-4" />
              </a>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            {isOwner && onDelete && (
              <button
                onClick={() => onDelete(project._id)}
                className="p-2 text-muted hover:text-rose-600 rounded-xl hover:bg-rose-500/10 transition"
                title="Delete Project"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}

            <button
              onClick={handleBookmark}
              disabled={savingBookmark}
              className={`p-2 rounded-xl transition ${
                bookmarked ? 'text-primary-strong bg-indigo-950 border border-indigo-800/60' : 'text-muted hover:text-ink hover:bg-panel'
              }`}
              title={bookmarked ? 'Remove Bookmark' : 'Save Project'}
            >
              <Bookmark className={`w-4 h-4 ${bookmarked ? 'fill-indigo-400' : ''}`} />
            </button>

            <button
              onClick={handleStar}
              disabled={starring}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition shadow-sm ${
                liked
                  ? 'bg-amber-500/20 text-amber-700 border border-amber-500/30 shadow-amber-500/10'
                  : 'bg-panel/80 text-ink hover:bg-line'
              }`}
            >
              <Star className={`w-4 h-4 ${liked ? 'fill-amber-400 text-amber-700 animate-pulse' : ''}`} />
              <span>{starCount}</span>
            </button>
          </div>
        </div>
        {actionError && <p role="alert" className="mt-2 text-xs text-rose-600">{actionError}</p>}
        <button onClick={() => setShowComments((open) => !open)} className="mt-3 text-xs font-semibold text-primary-strong" aria-expanded={showComments}>{showComments ? 'Hide discussion' : 'View discussion'}</button>
        {showComments && <CommentsPanel type="project" itemId={project._id} />}
      </div>
    </div>
  );
}
