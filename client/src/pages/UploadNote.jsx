import { useState } from 'react';
import API from '../services/api';
import { useToast } from '../context/ToastContext';

import { useNavigate } from 'react-router-dom';
import { UploadCloud, BookOpen, Tag, FileText, ArrowRight } from 'lucide-react';
import { validateFile, validateRequiredText } from '../utils/validation';

export default function UploadNote() {
  const { notify } = useToast();
  const navigate = useNavigate();

  const [title, setTitle] = useState('');
  const [course, setCourse] = useState('');
  const [tags, setTags] = useState('');
  const [file, setFile] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    const titleError = validateRequiredText(title, 'Note title', 160);
    if (titleError) return setError(titleError);
    const courseError = validateRequiredText(course, 'Course name', 120);
    if (courseError) return setError(courseError);
    const fileError = validateFile(file, {
      maxBytes: 20 * 1024 * 1024,
      allowedExtensions: ['pdf', 'doc', 'docx', 'ppt', 'pptx', 'png', 'jpg', 'jpeg', 'webp'],
    });
    if (fileError) return setError(fileError);

    setError('');
    setUploading(true);

    try {
      const formData = new FormData();
      formData.append('title', title);
      formData.append('course', course);
      formData.append('tags', tags);
      formData.append('file', file);

      await API.post('/notes', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });

      notify('Note uploaded.');
      navigate('/notes');
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to upload course note');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto px-3 sm:px-6 py-4 sm:py-12">
      <div className="bg-surface border border-line rounded-3xl p-8 shadow-2xl relative overflow-hidden">
        <div className="absolute top-0 right-0 w-48 h-48 bg-indigo-500/10 rounded-full blur-3xl pointer-events-none"></div>

        <div className="text-center mb-8">
          <div className="w-12 h-12 rounded-2xl bg-indigo-600 flex items-center justify-center text-white mx-auto mb-3 shadow-lg shadow-indigo-600/30">
            <UploadCloud className="w-6 h-6" />
          </div>
          <h2 className="text-2xl font-extrabold text-ink tracking-tight">Upload Course Note</h2>
          <p className="text-sm text-muted mt-1">Share PDFs, DOCs, or study notes with fellow students</p>
        </div>

        {error && (
          <div className="mb-6 p-3.5 bg-rose-500/10 border border-rose-500/30 rounded-xl text-rose-600 text-xs font-medium text-center">
            {error}
          </div>
        )}

        <form noValidate onSubmit={handleSubmit} className="space-y-5">
          <div>
            <label className="block text-xs font-bold text-ink uppercase tracking-wider mb-1.5">
              Note Title *
            </label>
            <div className="relative">
              <FileText className="w-5 h-5 text-muted absolute left-3.5 top-3" />
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. DBMS Unit 3 - Normalization & 3NF"
                className="w-full pl-11 pr-4 py-2.5 bg-panel/80 border border-line rounded-xl text-ink text-sm focus:outline-none focus:border-indigo-500 transition"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-ink uppercase tracking-wider mb-1.5">
              Course Name *
            </label>
            <div className="relative">
              <BookOpen className="w-5 h-5 text-muted absolute left-3.5 top-3" />
              <input
                type="text"
                list="course-suggestions"
                required
                value={course}
                onChange={(e) => setCourse(e.target.value)}
                placeholder="e.g. Database Management Systems"
                className="w-full pl-11 pr-4 py-2.5 bg-panel/80 border border-line rounded-xl text-ink text-sm focus:outline-none focus:border-indigo-500 transition"
              />
              <datalist id="course-suggestions">
                <option value="Database Management Systems" />
                <option value="Data Structures & Algorithms" />
                <option value="Web Development" />
                <option value="Artificial Intelligence" />
                <option value="Computer Networks" />
                <option value="Operating Systems" />
                <option value="Software Engineering" />
              </datalist>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-ink uppercase tracking-wider mb-1.5">
              Tags (comma separated)
            </label>
            <div className="relative">
              <Tag className="w-5 h-5 text-muted absolute left-3.5 top-3" />
              <input
                type="text"
                value={tags}
                onChange={(e) => setTags(e.target.value)}
                placeholder="normalization, 3NF, semester3, exam-prep"
                className="w-full pl-11 pr-4 py-2.5 bg-panel/80 border border-line rounded-xl text-ink text-sm focus:outline-none focus:border-indigo-500 transition"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-ink uppercase tracking-wider mb-1.5">
              Document File (PDF, DOC, DOCX, Image) *
            </label>
            <div className="p-6 border-2 border-dashed border-line hover:border-indigo-500 rounded-2xl text-center bg-canvas/40 transition">
              <input
                type="file"
                required
                accept=".pdf,.doc,.docx,.ppt,.pptx,.png,.jpg,.jpeg,.webp"
                onChange={(e) => setFile(e.target.files[0])}
                className="w-full text-xs text-muted file:mr-4 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-indigo-600 file:text-white hover:file:bg-indigo-500"
              />
              {file && (
                <p className="text-xs text-primary-strong mt-2 font-medium">
                  Selected file: {file.name} ({(file.size / (1024 * 1024)).toFixed(2)} MB)
                </p>
              )}
            </div>
          </div>

          <button
            type="submit"
            disabled={uploading}
            className="w-full py-3.5 px-4 bg-indigo-600 hover:bg-indigo-500 text-white font-bold rounded-xl shadow-lg shadow-indigo-600/30 flex items-center justify-center gap-2 transition duration-200"
          >
            <span>{uploading ? 'Uploading Note...' : 'Upload & Publish Note'}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>
      </div>
    </div>
  );
}
