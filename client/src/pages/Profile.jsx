import { useState, useEffect, useContext } from 'react';
import { useParams } from 'react-router-dom';
import API from '../services/api';
import { useToast } from '../context/ToastContext';
import ProfileCard from '../components/ProfileCard';
import ProjectCard from '../components/ProjectCard';
import NoteCard from '../components/NoteCard';
import { AuthContext } from '../context/AuthContext';
import { FolderGit2, FileText, X, Save } from 'lucide-react';
import { validateFile, validateRequiredText } from '../utils/validation';

export default function Profile() {
  const { notify } = useToast();
  const { id } = useParams();
  const { user, updateUser } = useContext(AuthContext);
  const profileId = id || user?._id;

  const [student, setStudent] = useState(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('projects');

  // Edit Modal State
  const [showEditModal, setShowEditModal] = useState(false);
  const [editForm, setEditForm] = useState({
    name: '',
    bio: '',
    education: '',
    skills: '',
  });
  const [avatarFile, setAvatarFile] = useState(null);
  const [saving, setSaving] = useState(false);
  const [profileError, setProfileError] = useState('');
  const [bookmarkedIds, setBookmarkedIds] = useState(new Set());
  const [bookmarkRevision, setBookmarkRevision] = useState(0);
  const userId = user?._id;

  useEffect(() => {
    const controller = new AbortController();
    setStudent(null);
    setShowEditModal(false);
    setAvatarFile(null);
    setLoading(Boolean(profileId));
    const load = async () => {
      try {
        const res = await API.get(`/users/${profileId}`, { signal: controller.signal });
        if (controller.signal.aborted) return;
        setStudent(res.data);
        if (userId?.toString() === profileId?.toString()) {
          setEditForm({
            name: res.data.name || '',
            bio: res.data.bio || '',
            education: res.data.education || '',
            skills: Array.isArray(res.data.skills) ? res.data.skills.join(', ') : '',
          });
        }
      } catch (err) {
        if (!controller.signal.aborted) console.error('Error fetching profile:', err);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    };
    if (profileId) load();
    return () => controller.abort();
  }, [profileId, userId]);

  useEffect(() => {
    const controller = new AbortController();
    setBookmarkedIds(new Set());
    if (userId) {
      API.get('/bookmarks', { signal: controller.signal }).then((res) => {
        if (!controller.signal.aborted) {
          setBookmarkedIds(new Set(res.data.filter((item) => item.itemId)
            .map((item) => `${item.itemType}:${item.itemId._id || item.itemId}`)));
        }
      }).catch((err) => {
        if (!controller.signal.aborted) console.error('Error loading bookmarks:', err);
      });
    }
    return () => controller.abort();
  }, [userId, bookmarkRevision]);

  const refreshBookmarks = () => setBookmarkRevision((revision) => revision + 1);

  const handleUpdateProfile = async (e) => {
    e.preventDefault();
    setProfileError('');
    const nameError = validateRequiredText(editForm.name, 'Full name', 80);
    if (nameError) return setProfileError(nameError);
    if (String(editForm.bio || '').trim().length > 1000) return setProfileError('Bio must be 1000 characters or fewer.');
    if (String(editForm.education || '').trim().length > 200) return setProfileError('Education must be 200 characters or fewer.');
    if (String(editForm.skills || '').trim().length > 300) return setProfileError('Skills must be 300 characters or fewer.');
    if (avatarFile) {
      const fileError = validateFile(avatarFile, {
        maxBytes: 5 * 1024 * 1024,
        allowedExtensions: ['png', 'jpg', 'jpeg', 'webp'],
      });
      if (fileError) return setProfileError(fileError);
    }
    setSaving(true);
    try {
      const formData = new FormData();
      formData.append('name', editForm.name);
      formData.append('bio', editForm.bio);
      formData.append('education', editForm.education);
      formData.append('skills', editForm.skills);
      if (avatarFile) {
        formData.append('profilePic', avatarFile);
      }

      const res = await API.put(`/users/${user._id}`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });

      updateUser(res.data);
      setStudent((prev) => ({ ...prev, ...res.data }));
      setAvatarFile(null);
      setShowEditModal(false);
      notify('Profile saved.');
    } catch (err) {
      console.error('Error updating profile:', err);
      setProfileError(err.response?.data?.message || 'Failed to save profile changes.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <div className="py-20 text-center text-muted">Loading student profile...</div>;
  }

  if (!student) {
    return <div className="py-20 text-center text-rose-600 font-semibold">Student profile not found.</div>;
  }

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-8 space-y-5 sm:space-y-8">
      {/* Student Profile Banner Header */}
      <ProfileCard student={student} onEditClick={() => setShowEditModal(true)} />

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-line pb-3">
        <button
          onClick={() => setActiveTab('projects')}
          className={`flex items-center gap-2 px-5 py-2.5 rounded-2xl text-sm font-bold transition ${
            activeTab === 'projects'
              ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/30'
              : 'text-muted hover:text-ink bg-surface border border-line'
          }`}
        >
          <FolderGit2 className="w-4 h-4" /> Projects ({student.projects?.length || 0})
        </button>
        <button
          onClick={() => setActiveTab('notes')}
          className={`flex items-center gap-2 px-5 py-2.5 rounded-2xl text-sm font-bold transition ${
            activeTab === 'notes'
              ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/30'
              : 'text-muted hover:text-ink bg-surface border border-line'
          }`}
        >
          <FileText className="w-4 h-4" /> Course Notes ({student.notes?.length || 0})
        </button>
      </div>

      {/* Tab Content */}
      {activeTab === 'projects' ? (
        student.projects && student.projects.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {student.projects.map((p) => (
              <ProjectCard key={p._id} project={{ ...p, owner: student }}
                isBookmarked={bookmarkedIds.has(`project:${p._id}`)} onUpdate={refreshBookmarks} />
            ))}
          </div>
        ) : (
          <div className="py-16 text-center bg-surface/40 border border-line rounded-3xl">
            <p className="text-sm text-muted">No showcase projects posted yet.</p>
          </div>
        )
      ) : student.notes && student.notes.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {student.notes.map((n) => (
            <NoteCard key={n._id} note={{ ...n, uploadedBy: student }}
              isBookmarked={bookmarkedIds.has(`note:${n._id}`)} onUpdate={refreshBookmarks} />
          ))}
        </div>
      ) : (
        <div className="py-16 text-center bg-surface/40 border border-line rounded-3xl">
          <p className="text-sm text-muted">No course notes uploaded yet.</p>
        </div>
      )}

      {/* Edit Profile Modal */}
      {showEditModal && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-start sm:items-center justify-center overflow-y-auto p-2 sm:p-4">
          <div className="bg-surface border border-line w-full max-w-md max-h-[calc(100dvh-1rem)] overflow-y-auto rounded-2xl sm:rounded-3xl p-4 sm:p-8 shadow-2xl relative">
            <button
              onClick={() => { setAvatarFile(null); setShowEditModal(false); }}
              className="absolute top-5 right-5 text-muted hover:text-ink p-1 rounded-lg hover:bg-panel"
            >
              <X className="w-5 h-5" />
            </button>

            <h3 className="text-xl font-extrabold text-ink mb-4">Edit Profile</h3>

            {profileError && (
              <div className="mb-4 p-3 bg-rose-500/10 border border-rose-500/30 rounded-xl text-rose-600 text-xs font-medium">
                {profileError}
              </div>
            )}

            <form noValidate onSubmit={handleUpdateProfile} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-ink uppercase mb-1">
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  maxLength={80}
                  value={editForm.name}
                  onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                  className="w-full px-4 py-2.5 bg-panel border border-line rounded-xl text-ink text-sm focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-ink uppercase mb-1">
                  Education / Degree
                </label>
                <input
                  type="text"
                  maxLength={200}
                  value={editForm.education}
                  onChange={(e) => setEditForm({ ...editForm, education: e.target.value })}
                  placeholder="e.g. B.Tech Computer Science"
                  className="w-full px-4 py-2.5 bg-panel border border-line rounded-xl text-ink text-sm focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-ink uppercase mb-1">
                  Skills (comma separated)
                </label>
                <input
                  type="text"
                  maxLength={300}
                  value={editForm.skills}
                  onChange={(e) => setEditForm({ ...editForm, skills: e.target.value })}
                  placeholder="React, Node.js, Python, Java"
                  className="w-full px-4 py-2.5 bg-panel border border-line rounded-xl text-ink text-sm focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-ink uppercase mb-1">
                  Bio
                </label>
                <textarea
                  rows={3}
                  maxLength={1000}
                  value={editForm.bio}
                  onChange={(e) => setEditForm({ ...editForm, bio: e.target.value })}
                  className="w-full px-4 py-2.5 bg-panel border border-line rounded-xl text-ink text-sm focus:outline-none focus:border-indigo-500"
                ></textarea>
              </div>

              <div>
                <label className="block text-xs font-bold text-ink uppercase mb-1">
                  Profile Picture Avatar
                </label>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => setAvatarFile(e.target.files[0])}
                  className="w-full text-xs text-muted file:mr-4 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-indigo-600 file:text-white hover:file:bg-indigo-500"
                />
              </div>

              <button
                type="submit"
                disabled={saving}
                className="w-full py-3 bg-indigo-600 hover:bg-indigo-500 text-white font-bold rounded-xl shadow-lg shadow-indigo-600/30 flex items-center justify-center gap-2 transition"
              >
                <Save className="w-4 h-4" />
                <span>{saving ? 'Saving Changes...' : 'Save Profile'}</span>
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
