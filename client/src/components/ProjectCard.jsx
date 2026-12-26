import { useState, useContext, useEffect, useRef } from 'react';
import { Star, Bookmark, ExternalLink, Github, Trash2, MessageSquare } from 'lucide-react';
import { AuthContext } from '../context/AuthContext';
import API from '../services/api';
import { Link, useLocation } from 'react-router-dom';
import { getMediaUrl } from '../utils/urlHelper';
import CommentsPanel from './CommentsPanel';
import ProjectArtwork from './ProjectArtwork';
import { useToast } from '../context/ToastContext';

function ProjectCover({ project }) {
  const [failed, setFailed] = useState(false);
  return (
    <Link to={'/explore?project=' + project._id} aria-label={'View ' + project.title} className="relative block aspect-[2.15/1] overflow-hidden bg-[#DCEBFC]">
      {project.screenshot && !failed ? (
        <div className="absolute inset-0 flex items-center justify-center bg-gradient-to-br from-[#DCEBFC] to-[#A9C9F0] px-[9%] pb-[5%] pt-[5%]">
          <div className="flex h-full w-full flex-col overflow-hidden rounded-lg border border-[#B4CBE8] bg-[#F8FBFF] shadow-lg">
            <div aria-hidden="true" className="flex h-5 shrink-0 items-center gap-1 border-b border-[#D6E3F3] px-2">
              <span className="h-1.5 w-1.5 rounded-full bg-[#8DAED8]" /><span className="h-1.5 w-1.5 rounded-full bg-[#A9C6E9]" /><span className="h-1.5 w-1.5 rounded-full bg-[#C3D8F1]" />
            </div>
            <img src={getMediaUrl(project.screenshot)} alt={`${project.title} preview`} className="min-h-0 w-full flex-1 object-cover object-top" onError={() => setFailed(true)} />
          </div>
        </div>
      ) : <ProjectArtwork seed={project.title || project._id} className="absolute inset-0 h-full w-full" />}
    </Link>
  );
}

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

  const stack = Array.isArray(project.techStack) ? project.techStack
    : typeof project.techStack === 'string' ? project.techStack.split(',').map((item) => item.trim()).filter(Boolean) : [];

  return (
    <article className="group flex min-w-0 flex-col overflow-hidden rounded-[1.35rem] border border-[#B9CDE3] bg-[#F2F8FF] shadow-sm transition hover:border-primary/40 hover:shadow-lg">
      <ProjectCover project={project} />
      <div className="flex flex-1 flex-col p-5">
        {project.owner && typeof project.owner === 'object' && (
          <Link to={'/profile/' + project.owner._id} className="mb-3 inline-flex w-fit items-center gap-2 text-sm font-medium text-muted hover:text-primary-strong">
            {project.owner.profilePic ? (
              <img src={getMediaUrl(project.owner.profilePic)} alt="" className="h-7 w-7 rounded-full border border-line object-cover" />
            ) : (
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-primary-soft text-xs font-bold text-primary-strong">{project.owner.name?.charAt(0)?.toUpperCase() || 'S'}</span>
            )}
            {project.owner.name || 'Student'}
          </Link>
        )}
        <h3 className="text-lg font-bold leading-snug tracking-tight text-ink">
          <Link to={'/explore?project=' + project._id} className="hover:text-primary-strong">{project.title}</Link>
        </h3>
        <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-muted">{project.description}</p>
        {stack.length > 0 && <div className="mt-4 flex flex-wrap gap-1.5">
          {stack.slice(0, 4).map((tech, index) => <span key={index} className="rounded-lg border border-line bg-panel/60 px-2.5 py-1 text-xs font-medium text-primary-strong">{tech}</span>)}
          {stack.length > 4 && <span className="px-1 py-1 text-xs text-muted">+{stack.length - 4}</span>}
        </div>}

        <div className="mt-auto pt-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
            <div className="flex items-center gap-1">
              {project.githubLink && <a href={project.githubLink} target="_blank" rel="noreferrer" aria-label="GitHub repository"
                className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-semibold text-muted hover:bg-panel hover:text-ink">
                <Github className="h-4 w-4" /> Code
              </a>}
              {project.liveLink && <a href={project.liveLink} target="_blank" rel="noreferrer" aria-label="Live demo"
                className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-semibold text-muted hover:bg-panel hover:text-ink">
                <ExternalLink className="h-4 w-4" /> Demo
              </a>}
            </div>
            <div className="flex items-center gap-1">
              {isOwner && onDelete && <button onClick={() => onDelete(project._id)} aria-label="Delete project"
                className="rounded-lg p-2 text-muted hover:bg-rose-500/10 hover:text-rose-600"><Trash2 className="h-4 w-4" /></button>}
              <button onClick={handleBookmark} disabled={savingBookmark} aria-label={bookmarked ? 'Remove bookmark' : 'Save project'} aria-pressed={bookmarked}
                className={'rounded-lg p-2 transition ' + (bookmarked ? 'bg-primary-soft text-primary-strong' : 'text-muted hover:bg-panel hover:text-ink')}>
                <Bookmark className={'h-4 w-4 ' + (bookmarked ? 'fill-primary/20' : '')} />
              </button>
              <button onClick={handleStar} disabled={starring} aria-label={(liked ? 'Remove star, ' : 'Star project, ') + starCount + ' stars'} aria-pressed={liked}
                className={'inline-flex items-center gap-1.5 rounded-lg px-2 py-2 text-sm font-semibold transition ' +
                  (liked ? 'bg-amber-500/15 text-amber-700' : 'text-muted hover:bg-panel hover:text-ink')}>
                <Star className={'h-4 w-4 ' + (liked ? 'fill-amber-400' : '')} /> {starCount}
              </button>
            </div>
          </div>
          <button onClick={() => setShowComments((open) => !open)} aria-expanded={showComments}
            className="mt-2 inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-semibold text-primary-strong hover:bg-panel">
            <MessageSquare className="h-4 w-4" /> {showComments ? 'Hide discussion' : 'View discussion'}
          </button>
        </div>
        {actionError && <p role="alert" className="mt-2 text-xs text-rose-600">{actionError}</p>}
        {showComments && <CommentsPanel type="project" itemId={project._id} />}
      </div>
    </article>
  );
}
