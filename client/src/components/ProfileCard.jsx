import { useContext, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AuthContext } from '../context/AuthContext';
import { SocketContext } from '../context/SocketContext';
import { GraduationCap, MessageSquare, ShieldCheck } from 'lucide-react';
import { getMediaUrl } from '../utils/urlHelper';

function StudentBanner({ name }) {
  const colors = [
    ['#D9EAFD', '#A8C9F1', '#5385C6'],
    ['#DDF0EB', '#A9D6C9', '#4F9382'],
    ['#E9E4FA', '#C5B8ED', '#8572BE'],
  ];
  const index = Array.from(name || '').reduce((sum, char) => sum + char.charCodeAt(0), 0) % colors.length;
  const [start, end, line] = colors[index];
  return (
    <div className="relative h-24 overflow-hidden" aria-hidden="true" style={{ background: `linear-gradient(115deg, ${start}, ${end})` }}>
      <svg viewBox="0 0 360 90" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 h-full w-full" fill="none">
        <g stroke={line} strokeOpacity=".48" strokeWidth="1.3">
          <path d="M135 100C180 20 238 6 375 35M148 103C193 23 251 9 388 38M161 106C206 26 264 12 401 41M174 109C219 29 277 15 414 44M187 112C232 32 290 18 427 47M200 115C245 35 303 21 440 50M213 118C258 38 316 24 453 53" />
        </g>
      </svg>
    </div>
  );
}

export default function ProfileCard({ student, variant = 'profile' }) {
  const { user } = useContext(AuthContext);
  const { onlineUsers } = useContext(SocketContext);
  const navigate = useNavigate();
  const [imageFailed, setImageFailed] = useState(false);
  const isOnline = onlineUsers?.some((id) => id?.toString() === student?._id?.toString());

  const handleMessage = () => {
    if (!user) return navigate('/login');
    // Pass the friend's info to Chat page — let Chat page create/find the chat
    navigate('/chat', { state: { startChatWithUser: student } });
  };

  if (variant === 'directory') {
    const skills = Array.isArray(student.skills) ? student.skills : [];
    return (
      <article className="flex min-w-0 flex-col overflow-hidden rounded-2xl border border-line bg-[#f5f9ff] shadow-sm transition hover:border-primary/30 hover:shadow-lg">
        <StudentBanner name={student.name} />
        <div className="relative flex flex-1 flex-col px-5 pb-5">
          <div className="relative -mt-8 mb-3 flex items-end justify-between gap-2">
            {student.profilePic && !imageFailed ? (
              <img src={getMediaUrl(student.profilePic)} alt="" onError={() => setImageFailed(true)} className="h-16 w-16 rounded-2xl border-4 border-[#f5f9ff] object-cover shadow-sm" />
            ) : (
              <span className="flex h-16 w-16 items-center justify-center rounded-2xl border-4 border-[#f5f9ff] bg-primary text-xl font-bold text-on-primary shadow-sm">{student.name?.charAt(0)?.toUpperCase() || 'U'}</span>
            )}
            {isOnline && <span className="mb-1 inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-2.5 py-1 text-xs font-semibold text-emerald-700"><span className="h-2 w-2 rounded-full bg-emerald-500" /> Online</span>}
          </div>
          <h3 className="text-lg font-bold tracking-tight text-ink"><Link to={'/profile/' + student._id} className="hover:text-primary-strong">{student.name || 'Student'}</Link></h3>
          {student.education && <p className="mt-1 flex items-center gap-1.5 text-sm text-muted"><GraduationCap className="h-4 w-4 shrink-0" /> {student.education}</p>}
          {student.bio && <p className="mt-3 line-clamp-3 text-sm leading-relaxed text-muted">{student.bio}</p>}
          {skills.length > 0 && <div className="mt-4 flex flex-wrap gap-1.5">
            {skills.slice(0, 5).map((skill, index) => <span key={index} className="rounded-lg border border-line bg-panel/60 px-2.5 py-1 text-xs font-medium text-primary-strong">{skill}</span>)}
            {skills.length > 5 && <span className="px-1 py-1 text-xs text-muted">+{skills.length - 5}</span>}
          </div>}
          <div className="mt-auto flex flex-wrap gap-2 pt-5">
            <Link to={'/profile/' + student._id} className="flex-1 rounded-xl border border-line bg-surface px-3 py-2 text-center text-sm font-semibold text-ink hover:bg-panel">View profile</Link>
            <button onClick={handleMessage} className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-primary px-3 py-2 text-sm font-semibold text-on-primary hover:bg-primary-strong"><MessageSquare className="h-4 w-4" /> Message</button>
          </div>
        </div>
      </article>
    );
  }

  return (
    <div className="bg-surface/80 backdrop-blur-xl border border-line/80 hover:border-indigo-500/40 rounded-3xl p-6 shadow-2xl transition-all duration-300 hover:-translate-y-1 hover:shadow-indigo-500/10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6 group">
      {/* Student Details */}
      <div className="flex items-start gap-4">
        <div
          className="relative cursor-pointer"
          onClick={() => navigate(`/profile/${student._id}`)}
        >
          {student.profilePic ? (
            <img
              src={getMediaUrl(student.profilePic)}
              alt=""
              className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl object-cover border-2 border-indigo-500/40 group-hover:border-indigo-400 transition"
              onError={(e) => {
                e.currentTarget.style.display = 'none';
              }}
            />
          ) : (
            <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-gradient-to-tr from-indigo-600 to-purple-600 flex items-center justify-center font-extrabold text-white text-xl shadow-lg">
              {student.name?.charAt(0) || 'U'}
            </div>
          )}
          <span className={`absolute -bottom-1 -right-1 w-4 h-4 border-2 border-line rounded-full ${isOnline ? 'bg-emerald-500' : 'bg-line'}`}></span>
        </div>

        <div>
          <div className="flex items-center gap-2 mb-1">
            <button
              onClick={() => navigate(`/profile/${student._id}`)}
              className="text-lg font-extrabold text-ink hover:text-primary-strong transition tracking-tight"
            >
              {student.name}
            </button>
            <ShieldCheck className="w-4 h-4 text-primary-strong" title="Verified Student" />
          </div>

          {student.education && (
            <p className="text-xs text-muted flex items-center gap-1.5 mb-2 font-medium">
              <GraduationCap className="w-3.5 h-3.5 text-primary-strong" /> {student.education}
            </p>
          )}

          {student.bio && (
            <p className="text-xs text-ink line-clamp-2 max-w-lg mb-3">
              {student.bio}
            </p>
          )}

          {student.skills && student.skills.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {student.skills.map((skill, i) => (
                <span
                  key={i}
                  className="text-[10px] font-bold px-2.5 py-0.5 rounded-lg bg-indigo-950/60 text-primary-strong border border-indigo-800/40"
                >
                  {skill}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Profile Actions */}
      <div className="flex items-center gap-2 w-full sm:w-auto">
        <button
          onClick={() => navigate(`/profile/${student._id}`)}
          className="flex-1 sm:flex-none px-4 py-2.5 bg-panel hover:bg-line text-ink font-bold text-xs rounded-xl border border-line transition text-center"
        >
          View Profile
        </button>
        <button
          onClick={handleMessage}
          className="flex-1 sm:flex-none px-4 py-2.5 bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white font-bold text-xs rounded-xl shadow-lg shadow-indigo-600/30 transition text-center flex items-center justify-center gap-1.5"
        >
          <MessageSquare className="w-3.5 h-3.5" /> Message
        </button>
      </div>
    </div>
  );
}
