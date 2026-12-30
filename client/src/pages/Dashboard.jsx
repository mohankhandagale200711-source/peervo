import { useContext, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, BookOpen, Bot, Code2, FileText, FolderGit2, MessageSquare, Sparkles, Upload, Users } from 'lucide-react';
import API from '../services/api';
import { AuthContext } from '../context/AuthContext';
import { SocketContext } from '../context/SocketContext';
import { getMediaUrl } from '../utils/urlHelper';
import { useCampusStats } from '../hooks/useCampusStats';

const metrics = [
  { key: 'projects', label: 'Shared projects', icon: FolderGit2 },
  { key: 'notes', label: 'Study notes', icon: BookOpen },
  { key: 'students', label: 'Students', icon: Users },
];

const categories = ['All subjects', 'Computer Science', 'Data Structures', 'AI / ML', 'Systems', 'Mathematics'];
const cardClass = 'rounded-2xl border border-line/80 bg-[#f5f9ff] p-5 shadow-sm sm:p-6';

function WorkspaceArtwork() {
  return (
    <svg viewBox="0 0 340 230" fill="none" aria-hidden="true" style={{ maskImage: 'linear-gradient(to right, transparent, black 18%)' }} className="pointer-events-none absolute inset-y-0 right-0 hidden h-full w-[42%] md:block">
      <defs>
        <pattern id="workspace-grid" width="24" height="24" patternUnits="userSpaceOnUse">
          <path d="M24 0H0V24" stroke="#A5C9ED" strokeOpacity=".16" />
        </pattern>
        <linearGradient id="window-fill" x1="62" y1="35" x2="295" y2="210" gradientUnits="userSpaceOnUse">
          <stop stopColor="#39688F" /><stop offset="1" stopColor="#214568" />
        </linearGradient>
      </defs>
      <path d="M0 0H340V230H0z" fill="url(#workspace-grid)" />
      <g transform="rotate(-8 185 115)">
        <rect x="77" y="37" width="219" height="143" rx="12" fill="#224665" stroke="#80A9CF" strokeOpacity=".55" />
        <rect x="62" y="49" width="219" height="143" rx="12" fill="url(#window-fill)" stroke="#A0C7E8" strokeOpacity=".8" />
        <path d="M63 75H280" stroke="#98BDE0" strokeOpacity=".5" />
        <g fill="#A9D6E8"><circle cx="77" cy="62" r="2.5" /><circle cx="87" cy="62" r="2.5" /><circle cx="97" cy="62" r="2.5" /></g>
        <rect x="76" y="88" width="53" height="90" rx="6" fill="#1C4164" stroke="#86ADD0" strokeOpacity=".5" />
        <path d="M86 101H116M86 112H109M86 123H114M86 134H104" stroke="#A2C9E7" strokeWidth="3" strokeLinecap="round" strokeOpacity=".7" />
        <rect x="140" y="88" width="126" height="48" rx="6" fill="#315E83" stroke="#8BB4D8" strokeOpacity=".6" />
        <path d="M150 125 171 110 189 117 210 101 231 109 255 96" stroke="#83D1DA" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M146 151H219M146 163H250M146 175H232" stroke="#A2C9E7" strokeWidth="3" strokeLinecap="round" strokeOpacity=".65" />
      </g>
    </svg>
  );
}

function SectionHeader({ title, description, link, linkLabel }) {
  return (
    <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
      <div>
        <h2 className="text-lg font-bold tracking-tight text-ink">{title}</h2>
        <p className="mt-1 text-sm text-muted">{description}</p>
      </div>
      {link && <Link to={link} className="inline-flex items-center gap-1 text-sm font-semibold text-primary-strong hover:underline">
        {linkLabel} <ArrowRight className="h-4 w-4" />
      </Link>}
    </div>
  );
}

function ListMessage({ status, empty }) {
  return <p className="rounded-xl bg-panel/60 px-4 py-5 text-sm text-muted">
    {status === 'loading' ? 'Loading…' : status === 'error' ? 'Could not load this section. Please refresh to try again.' : empty}
  </p>;
}

export default function Dashboard() {
  const { user } = useContext(AuthContext);
  const { onlineUsers } = useContext(SocketContext);
  const stats = useCampusStats();
  const [projects, setProjects] = useState({ status: 'loading', items: [] });
  const [students, setStudents] = useState({ status: 'loading', items: [] });
  const [notes, setNotes] = useState({ status: 'loading', items: [] });
  const [category, setCategory] = useState(categories[0]);

  useEffect(() => {
    const controller = new AbortController();
    const load = (url, update, transform) => {
      API.get(url, { signal: controller.signal }).then(({ data }) => {
        if (!controller.signal.aborted) update({ status: 'ready', items: transform(Array.isArray(data) ? data : []) });
      }).catch(() => {
        if (!controller.signal.aborted) update({ status: 'error', items: [] });
      });
    };
    load('/projects?sort=trending', setProjects, (items) => items.slice(0, 3));
    load('/users/search', setStudents, (items) => items.filter((student) =>
      student._id?.toString() !== user?._id?.toString() && student.email !== 'ai@peervo.bot'
    ));
    return () => controller.abort();
  }, [user?._id]);

  useEffect(() => {
    const controller = new AbortController();
    API.get('/notes/search', {
      params: { sort: 'trending', q: category === categories[0] ? undefined : category },
      signal: controller.signal,
    }).then(({ data }) => {
      if (!controller.signal.aborted) setNotes({ status: 'ready', items: Array.isArray(data) ? data.slice(0, 3) : [] });
    }).catch(() => {
      if (!controller.signal.aborted) setNotes({ status: 'error', items: [] });
    });
    return () => controller.abort();
  }, [category]);

  const activeStudents = students.items.filter((student) => onlineUsers.includes(student._id)).slice(0, 4);
  const firstName = user?.name?.trim().split(/\s+/)[0];

  return (
    <div className="mx-auto max-w-[1600px] space-y-7 px-4 py-6 text-ink sm:px-6 sm:py-8 lg:px-8 xl:px-10">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary-strong">Dashboard</p>
          <h1 className="mt-1.5 text-3xl font-bold tracking-tight text-ink sm:text-4xl">Welcome back{firstName ? `, ${firstName.charAt(0).toUpperCase()}${firstName.slice(1)}` : ''}</h1>
          <p className="mt-2 text-sm text-muted sm:text-base">Your student workspace, all in one place.</p>
        </div>
        <Link to="/upload-note" className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-on-primary shadow-sm transition hover:bg-primary-strong">
          <Upload className="h-4 w-4" /> Upload note
        </Link>
      </header>

      <section aria-label="Quick actions" className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { to: '/explore', label: 'Explore projects', icon: FolderGit2 },
          { to: '/notes', label: 'Find study notes', icon: BookOpen },
          { to: '/chat', label: 'Open chat', icon: MessageSquare },
          { to: '/playground', label: 'Code playground', icon: Code2 },
        ].map(({ to, label, icon: Icon }) => (
          <Link key={to} to={to} className="group flex items-center gap-3 rounded-2xl border border-line bg-surface p-3.5 shadow-sm transition hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-lg sm:p-4">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary-strong transition group-hover:bg-primary group-hover:text-on-primary">
              <Icon className="h-5 w-5" />
            </span>
            <span className="text-sm font-bold text-ink">{label}</span>
          </Link>
        ))}
      </section>

      <div className="grid gap-4 lg:grid-cols-[1.8fr_0.8fr]">
        <section className="relative overflow-hidden rounded-3xl border border-[#31567b] bg-gradient-to-br from-[#142d4d] to-[#244f76] p-6 text-white shadow-lg sm:p-8">
          <WorkspaceArtwork />
          <div className="relative z-10 md:max-w-[62%]">
            <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-xs font-semibold text-[#d3e7fa]">
              <FolderGit2 className="h-3.5 w-3.5" /> Project library
            </div>
            <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">Discover student projects</h2>
            <p className="mt-2 max-w-md text-sm leading-relaxed text-[#dce9f7] sm:text-base">Explore ideas, technologies and work shared by the community.</p>
            <Link to="/explore" className="mt-5 inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-[#19447e] transition hover:bg-[#dce9f7]">
              Explore projects <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </section>

        <section className="relative flex flex-col items-start overflow-hidden rounded-3xl border border-[#b3d1e6] bg-gradient-to-br from-[#e8f6fb] to-[#cce4f5] p-6 shadow-sm sm:p-7">
          <svg viewBox="0 0 150 130" aria-hidden="true" className="pointer-events-none absolute right-0 top-0 h-28 w-32 opacity-60" fill="none" stroke="#87B8D3" strokeWidth="1">
            <path d="M30 0c0 48 42 86 120 86M46 0c0 40 36 71 104 71M62 0c0 32 30 56 88 56M78 0c0 24 24 41 72 41M94 0c0 16 18 26 56 26" />
          </svg>
          <span className="relative flex h-11 w-11 items-center justify-center rounded-2xl bg-[#176579] text-white shadow-sm"><Bot className="h-6 w-6" /></span>
          <div className="relative mt-4 flex-1">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[#176579]"><Sparkles className="h-3.5 w-3.5" /> AI assistant</div>
            <h2 className="mt-1 text-xl font-bold tracking-tight text-ink">Peervo AI</h2>
            <p className="mt-1.5 text-sm leading-relaxed text-muted">Get help with study topics and coding questions.</p>
          </div>
          <Link to="/chat" className="relative mt-5 inline-flex items-center gap-2 rounded-xl border border-[#a4c6da] bg-white/50 px-4 py-2.5 text-sm font-semibold text-[#16566c] transition hover:bg-white/80">
            Open chat <ArrowRight className="h-4 w-4" />
          </Link>
        </section>
      </div>

      <section aria-label="Community overview" className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-4">
        {metrics.map(({ key, label, icon: Icon }) => (
          <div key={key} className="flex items-center gap-4 rounded-2xl border border-line/80 bg-[#f5f9ff] px-5 py-4 shadow-sm">
            <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${key === 'notes' ? 'bg-[#d9eeeF] text-[#176579]' : key === 'students' ? 'bg-[#e3e5f7] text-[#4d5285]' : 'bg-primary-soft text-primary-strong'}`}><Icon className="h-5 w-5" /></span>
            <div>
              <p className="text-sm font-medium text-muted">{label}</p>
              <p className="text-2xl font-bold leading-tight tracking-tight text-ink">{stats?.[key]?.toLocaleString() ?? '—'}</p>
            </div>
          </div>
        ))}
      </section>

      <div className="grid gap-5 lg:grid-cols-[1.1fr_0.9fr]">
        <section className={cardClass}>
          <SectionHeader title="Popular projects" description="Projects shared by students." link="/explore" linkLabel="View all" />
          {projects.status !== 'ready' || !projects.items.length ? (
            <ListMessage status={projects.status} empty="No projects have been shared yet." />
          ) : (
            <div className="divide-y divide-line">
              {projects.items.map((project) => (
                <Link key={project._id} to={`/explore?project=${project._id}`} className="group flex items-start gap-3 rounded-lg py-4 transition hover:bg-panel/50">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary-strong"><FolderGit2 className="h-5 w-5" /></span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold text-ink group-hover:text-primary-strong">{project.title}</span>
                    <span className="mt-1 block line-clamp-2 text-sm text-muted">{project.description}</span>
                    <span className="mt-2 block text-xs font-medium text-muted">By {project.owner?.name || 'Student'}</span>
                  </span>
                  <ArrowRight className="mt-1 h-4 w-4 shrink-0 text-muted transition group-hover:translate-x-1" />
                </Link>
              ))}
            </div>
          )}
        </section>

        <section className={cardClass}>
          <SectionHeader title="Study notes" description="Browse shared learning material." link="/notes" linkLabel="View all" />
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <label className="flex flex-wrap items-center gap-2 text-sm font-medium text-muted">
              Subject
              <select value={category} onChange={(event) => {
                setNotes({ status: 'loading', items: [] });
                setCategory(event.target.value);
              }} className="rounded-lg border border-line bg-surface px-3 py-1.5 text-sm text-ink">
                {categories.map((subject) => <option key={subject} value={subject}>{subject}</option>)}
              </select>
            </label>
            <Link to="/upload-note" className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary-strong hover:underline"><Upload className="h-4 w-4" /> Upload note</Link>
          </div>
          {notes.status !== 'ready' || !notes.items.length ? (
            <ListMessage status={notes.status} empty="No notes found for this subject." />
          ) : (
            <div className="divide-y divide-line">
              {notes.items.map((note) => (
                <Link key={note._id} to={`/notes?note=${note._id}`} className="group flex items-start gap-3 rounded-lg py-4 transition hover:bg-panel/50">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-cyan-500/10 text-cyan-700"><FileText className="h-5 w-5" /></span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold text-ink group-hover:text-primary-strong">{note.title}</span>
                    <span className="mt-1 block text-sm text-muted">{note.course || 'General'} · {note.uploadedBy?.name || 'Student'}</span>
                  </span>
                  <ArrowRight className="mt-1 h-4 w-4 shrink-0 text-muted transition group-hover:translate-x-1" />
                </Link>
              ))}
            </div>
          )}
        </section>
      </div>

      <section className={cardClass}>
        <SectionHeader title="Students online" description="Find someone to collaborate with." link="/explore" linkLabel="Explore students" />
        {students.status !== 'ready' || !activeStudents.length ? (
          <ListMessage status={students.status} empty="No other students are online right now." />
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {activeStudents.map((student) => (
              <div key={student._id} className="flex flex-wrap items-center gap-3 rounded-xl border border-line p-3">
                {student.profilePic ? <img src={getMediaUrl(student.profilePic)} alt="" className="h-10 w-10 rounded-full object-cover" /> :
                  <span className="flex h-10 w-10 items-center justify-center rounded-full bg-primary text-on-primary font-bold">{student.name?.charAt(0) || 'S'}</span>}
                <Link to={`/profile/${student._id}`} className="min-w-0 flex-1 font-semibold text-primary-strong hover:underline">{student.name || 'Student'}</Link>
                <Link to="/chat" state={{ startChatWithUser: student }} className="inline-flex items-center gap-1 rounded-lg bg-panel px-3 py-2 text-sm font-semibold text-primary-strong hover:bg-primary hover:text-on-primary">
                  <MessageSquare className="h-4 w-4" /> Message
                </Link>
              </div>
            ))}
          </div>
        )}
        <p className="mt-3 flex items-center gap-2 text-xs text-muted"><Users className="h-4 w-4" /> Online status updates as students connect.</p>
      </section>
    </div>
  );
}
