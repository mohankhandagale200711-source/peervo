import { useState, useEffect, useContext } from 'react';
import API from '../services/api';
import { useToast } from '../context/ToastContext';
import { SocketContext } from '../context/SocketContext';
import { Users, FolderGit2, FileText, ShieldCheck, Trash2, RefreshCw, Sparkles, Activity } from 'lucide-react';
import { getMediaUrl } from '../utils/urlHelper';

export default function AdminDashboard() {
  const { notify, confirm } = useToast();
  const { onlineUsers } = useContext(SocketContext);
  const [stats, setStats] = useState(null);
  const [students, setStudents] = useState([]);
  const [content, setContent] = useState({ projects: [], notes: [] });
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const fetchAdminData = async () => {
    setLoading(true);
    setLoadError('');
    try {
      const [statsResult, usersResult, contentResult] = await Promise.allSettled([
        API.get('/admin/stats'),
        API.get('/admin/users'),
        API.get('/admin/content'),
      ]);

      const errors = [];
      if (statsResult.status === 'fulfilled') {
        setStats(statsResult.value.data);
      } else {
        errors.push(`Analytics: ${statsResult.reason?.response?.data?.message || statsResult.reason?.message || 'Request failed'}`);
      }

      if (usersResult.status === 'fulfilled' && Array.isArray(usersResult.value.data)) {
        setStudents(usersResult.value.data);
      } else if (usersResult.status === 'fulfilled') {
        setStudents([]);
        errors.push('Users: The server returned an unexpected response.');
      } else {
        errors.push(`Users: ${usersResult.reason?.response?.data?.message || usersResult.reason?.message || 'Request failed'}`);
      }

      if (contentResult.status === 'fulfilled') {
        const adminContent = contentResult.value.data;
        if (Array.isArray(adminContent?.projects) && Array.isArray(adminContent?.notes)) {
          setContent(adminContent);
        } else {
          errors.push('Content: The server returned an unexpected response.');
        }
      } else {
        errors.push(`Content: ${contentResult.reason?.response?.data?.message || contentResult.reason?.message || 'Request failed'}`);
      }

      setLoadError(errors.join(' '));
    } catch (err) {
      setLoadError(err?.message || 'Could not load admin data.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAdminData();
  }, []);

  const handleDeleteStudent = async (userId, userName) => {
    if (!await confirm(`Are you sure you want to delete student account "${userName}" and all their data?`)) return;
    try {
      await API.delete(`/admin/user/${userId}`);
      notify('Student deleted.');
      setStudents(students.filter((s) => s._id?.toString() !== userId?.toString()));
      const deletedProjects = content.projects.filter((project) =>
        (project.owner?._id || project.owner)?.toString() === userId?.toString()
      ).length;
      const deletedNotes = content.notes.filter((note) =>
        (note.uploadedBy?._id || note.uploadedBy)?.toString() === userId?.toString()
      ).length;
      setContent((current) => ({
        projects: current.projects.filter((project) =>
          (project.owner?._id || project.owner)?.toString() !== userId?.toString()
        ),
        notes: current.notes.filter((note) =>
          (note.uploadedBy?._id || note.uploadedBy)?.toString() !== userId?.toString()
        ),
      }));
      setStats((current) => current && ({
        ...current,
        totalUsers: Math.max(0, current.totalUsers - 1),
        totalProjects: Math.max(0, current.totalProjects - deletedProjects),
        totalNotes: Math.max(0, current.totalNotes - deletedNotes),
      }));
    } catch (err) {
      console.error('Failed to delete student:', err);
      setLoadError(err?.response?.data?.message || 'Could not delete student account.');
    }
  };

  const handleDeleteContent = async (type, item) => {
    const itemLabel = type === 'note' ? 'course note' : 'project';
    if (!await confirm(`Are you sure you want to delete ${itemLabel} "${item.title}"?`)) return;

    try {
      await API.delete(`/${type === 'note' ? 'notes' : 'projects'}/${item._id}`);
      notify('Content deleted.');
      const collection = type === 'note' ? 'notes' : 'projects';
      setContent((current) => ({
        ...current,
        [collection]: current[collection].filter((entry) => entry._id !== item._id),
      }));
      setStats((current) => current && ({
        ...current,
        [type === 'note' ? 'totalNotes' : 'totalProjects']: Math.max(
          0,
          current[type === 'note' ? 'totalNotes' : 'totalProjects'] - 1
        ),
      }));
    } catch (err) {
      setLoadError(err?.response?.data?.message || `Could not delete ${itemLabel}.`);
    }
  };

  if (loading) {
    return (
      <div className="py-20 text-center text-muted flex items-center justify-center gap-2">
        <div className="w-5 h-5 rounded-full border-2 border-indigo-500 border-t-transparent animate-spin"></div>
        <span>Loading Admin Analytics Dashboard...</span>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-surface/80 border border-line p-6 rounded-3xl shadow-xl backdrop-blur-xl">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-indigo-600/20 text-primary-strong flex items-center justify-center font-bold">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-2xl font-extrabold text-ink tracking-tight flex items-center gap-2">
              Admin & System Analytics Dashboard
              <Sparkles className="w-4 h-4 text-primary-strong" />
            </h1>
            <p className="text-xs text-muted">
              Live platform metrics, user management, and cloud database stats
            </p>
          </div>
        </div>

        <button
          onClick={fetchAdminData}
          className="flex items-center gap-2 px-4 py-2 bg-panel hover:bg-line text-ink font-bold text-xs rounded-xl border border-line transition"
        >
          <RefreshCw className="w-3.5 h-3.5" /> Refresh Analytics
        </button>
      </div>

      {loadError && (
        <div role="alert" className="rounded-2xl border border-rose-500/40 bg-rose-500/10 px-5 py-4 text-sm text-rose-200">
          <p className="font-bold">Some admin data could not be loaded.</p>
          <p className="mt-1">{loadError}</p>
        </div>
      )}

      {/* Analytics Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Total Registered Students */}
        <div className="bg-surface/80 border border-line p-6 rounded-3xl shadow-xl flex items-center justify-between">
          <div>
            <p className="text-xs font-bold text-muted uppercase tracking-wider mb-1">Registered Students</p>
            <h3 className="text-3xl font-extrabold text-ink">{stats?.totalUsers || 0}</h3>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-indigo-500/10 text-primary-strong border border-indigo-500/30 flex items-center justify-center">
            <Users className="w-6 h-6" />
          </div>
        </div>

        {/* Active Online Students */}
        <div className="bg-surface/80 border border-line p-6 rounded-3xl shadow-xl flex items-center justify-between">
          <div>
            <p className="text-xs font-bold text-muted uppercase tracking-wider mb-1">Currently Online</p>
            <h3 className="text-3xl font-extrabold text-emerald-400 flex items-center gap-2">
              {onlineUsers.length}
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-ping"></span>
            </h3>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 flex items-center justify-center">
            <Activity className="w-6 h-6" />
          </div>
        </div>

        {/* Projects Showcased */}
        <div className="bg-surface/80 border border-line p-6 rounded-3xl shadow-xl flex items-center justify-between">
          <div>
            <p className="text-xs font-bold text-muted uppercase tracking-wider mb-1">Projects Showcased</p>
            <h3 className="text-3xl font-extrabold text-ink">{stats?.totalProjects || 0}</h3>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-purple-500/10 text-primary-strong border border-purple-500/30 flex items-center justify-center">
            <FolderGit2 className="w-6 h-6" />
          </div>
        </div>

        {/* Course Study Notes */}
        <div className="bg-surface/80 border border-line p-6 rounded-3xl shadow-xl flex items-center justify-between">
          <div>
            <p className="text-xs font-bold text-muted uppercase tracking-wider mb-1">Study Notes Shared</p>
            <h3 className="text-3xl font-extrabold text-ink">{stats?.totalNotes || 0}</h3>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-amber-500/10 text-amber-700 border border-amber-500/30 flex items-center justify-center">
            <FileText className="w-6 h-6" />
          </div>
        </div>
      </div>

      {/* Student Directory & Moderation Table */}
      <div className="bg-surface/80 border border-line rounded-3xl p-6 shadow-xl space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-extrabold text-ink tracking-tight">Student Directory & Moderation</h3>
          <span className="text-xs text-muted font-mono">Total Users: {students.length}</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-ink">
            <thead className="bg-canvas text-muted uppercase font-bold text-[10px] tracking-wider">
              <tr>
                <th className="p-3.5 rounded-l-xl">Student Name</th>
                <th className="p-3.5">Email</th>
                <th className="p-3.5">Education / Degree</th>
                <th className="p-3.5">Status</th>
                <th className="p-3.5 text-right rounded-r-xl">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line/80 font-medium">
              {students.length === 0 ? (
                <tr>
                  <td colSpan="5" className="p-8 text-center text-muted">
                    {loadError
                      ? 'The user list is unavailable. Check the error message above and refresh after fixing the connection.'
                      : 'No registered users yet. Accounts appear here after users complete email verification and registration.'}
                  </td>
                </tr>
              ) : students.map((student) => {
                const isOnline = onlineUsers.includes(student._id);
                return (
                  <tr key={student._id} className="hover:bg-panel/40 transition">
                    <td className="p-3.5 flex items-center gap-2.5 font-bold text-ink">
                      {student.profilePic ? (
                        <img src={getMediaUrl(student.profilePic)} alt="" className="w-7 h-7 rounded-full object-cover border border-indigo-500/40" onError={(e) => { e.currentTarget.style.display = 'none'; }} />
                      ) : (
                        <div className="w-7 h-7 rounded-full bg-indigo-600 text-white font-bold text-[10px] flex items-center justify-center">
                          {student.name?.charAt(0)}
                        </div>
                      )}
                      <span>{student.name}</span>
                    </td>
                    <td className="p-3.5 text-muted">{student.email}</td>
                    <td className="p-3.5 text-muted">{student.education || 'Student'}</td>
                    <td className="p-3.5">
                      <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                        isOnline ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40' : 'bg-panel text-muted'
                      }`}>
                        {isOnline ? '● Online' : 'Offline'}
                      </span>
                    </td>
                    <td className="p-3.5 text-right">
                      <button
                        onClick={() => handleDeleteStudent(student._id, student.name)}
                        className="p-1.5 text-muted hover:text-rose-600 hover:bg-rose-500/10 rounded-lg transition"
                        title="Delete Student Account"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <div className="bg-surface/80 border border-line rounded-3xl p-6 shadow-xl space-y-4">
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-lg font-extrabold text-ink tracking-tight">Project Moderation</h3>
            <span className="text-xs text-muted font-mono">{content.projects.length} projects</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-ink">
              <thead className="bg-canvas text-muted uppercase font-bold text-[10px] tracking-wider">
                <tr>
                  <th className="p-3 rounded-l-xl">Project</th>
                  <th className="p-3">Owner</th>
                  <th className="p-3 text-right rounded-r-xl">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line/80">
                {content.projects.length === 0 ? (
                  <tr><td colSpan="3" className="p-6 text-center text-muted">No projects found.</td></tr>
                ) : content.projects.map((project) => (
                  <tr key={project._id} className="hover:bg-panel/40">
                    <td className="p-3 font-semibold text-ink">{project.title}</td>
                    <td className="p-3 text-muted">{project.owner?.name || 'Unknown user'}</td>
                    <td className="p-3 text-right">
                      <button
                        onClick={() => handleDeleteContent('project', project)}
                        className="p-1.5 text-muted hover:text-rose-600 hover:bg-rose-500/10 rounded-lg transition"
                        title={`Delete project ${project.title}`}
                        aria-label={`Delete project ${project.title}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="bg-surface/80 border border-line rounded-3xl p-6 shadow-xl space-y-4">
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-lg font-extrabold text-ink tracking-tight">Course Note Moderation</h3>
            <span className="text-xs text-muted font-mono">{content.notes.length} notes</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-ink">
              <thead className="bg-canvas text-muted uppercase font-bold text-[10px] tracking-wider">
                <tr>
                  <th className="p-3 rounded-l-xl">Note</th>
                  <th className="p-3">Uploader</th>
                  <th className="p-3 text-right rounded-r-xl">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line/80">
                {content.notes.length === 0 ? (
                  <tr><td colSpan="3" className="p-6 text-center text-muted">No course notes found.</td></tr>
                ) : content.notes.map((note) => (
                  <tr key={note._id} className="hover:bg-panel/40">
                    <td className="p-3">
                      <p className="font-semibold text-ink">{note.title}</p>
                      <p className="text-[10px] text-muted">{note.course}</p>
                    </td>
                    <td className="p-3 text-muted">{note.uploadedBy?.name || 'Unknown user'}</td>
                    <td className="p-3 text-right">
                      <button
                        onClick={() => handleDeleteContent('note', note)}
                        className="p-1.5 text-muted hover:text-rose-600 hover:bg-rose-500/10 rounded-lg transition"
                        title={`Delete note ${note.title}`}
                        aria-label={`Delete note ${note.title}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
