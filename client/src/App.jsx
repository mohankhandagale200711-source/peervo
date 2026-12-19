import React, { useState, useContext, useEffect } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { AuthProvider, AuthContext } from './context/AuthContext';
import { SocketProvider, SocketContext } from './context/SocketContext';
import { NotificationProvider } from './context/NotificationContext';
import { PhoneCall, Video, X } from 'lucide-react';

import Navbar from './components/Navbar';
import SplashScreen from './components/SplashScreen';
import Login from './pages/Login';
import Register from './pages/Register';
import Explore from './pages/Explore';
import Dashboard from './pages/Dashboard';
import Notes from './pages/Notes';
import UploadNote from './pages/UploadNote';
import Bookmarks from './pages/Bookmarks';
import Profile from './pages/Profile';
import Chat from './pages/Chat';
import AdminDashboard from './pages/AdminDashboard';

import { checkIsAdmin } from './utils/admin';

const ProtectedRoute = ({ children }) => {
  const { user, loading } = useContext(AuthContext);
  if (loading) return <div className="p-8 text-center text-slate-400">Loading Peervo...</div>;
  if (!user) return <Navigate to="/login" replace />;
  return children;
};

const AdminRoute = ({ children }) => {
  const { user, loading } = useContext(AuthContext);
  if (loading) return <div className="p-8 text-center text-slate-400">Loading Peervo...</div>;
  if (!user) return <Navigate to="/login" replace />;
  const hasAdminAccess = checkIsAdmin(user);
  if (!hasAdminAccess) return <Navigate to="/explore" replace />;
  return children;
};

const IncomingCallBanner = () => {
  const { socket } = useContext(SocketContext);
  const location = useLocation();
  const navigate = useNavigate();
  const [incomingCall, setIncomingCall] = useState(null);

  useEffect(() => {
    if (!socket) return;
    const onVideo = (data) => setIncomingCall({ ...data, type: 'video' });
    const onAudio = (data) => setIncomingCall({ ...data, type: 'audio' });
    const onEnd = () => setIncomingCall(null);

    socket.on('call_incoming', onVideo);
    socket.on('call_incoming_audio', onAudio);
    socket.on('call_ended', onEnd);
    socket.on('call_ended_audio', onEnd);
    return () => {
      socket.off('call_incoming', onVideo);
      socket.off('call_incoming_audio', onAudio);
      socket.off('call_ended', onEnd);
      socket.off('call_ended_audio', onEnd);
    };
  }, [socket]);

  if (!incomingCall || location.pathname === '/chat') return null;

  return (
    <div className="fixed bottom-4 right-4 z-50 flex items-center gap-3 rounded-2xl border border-indigo-500/40 bg-slate-900/95 p-4 shadow-2xl backdrop-blur-xl">
      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600/20 text-indigo-400">
        {incomingCall.type === 'video' ? <Video className="h-5 w-5" /> : <PhoneCall className="h-5 w-5" />}
      </div>
      <div className="pr-2">
        <p className="text-sm font-bold text-white">{incomingCall.name || 'Peer'} is calling...</p>
        <p className="text-xs text-slate-400">Incoming {incomingCall.type} call</p>
      </div>
      <button
        type="button"
        onClick={() => {
          navigate('/chat');
          setIncomingCall(null);
        }}
        className="rounded-xl bg-emerald-600 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-500 transition"
      >
        Open Chat
      </button>
      <button
        type="button"
        onClick={() => setIncomingCall(null)}
        className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
        aria-label="Dismiss call notification"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
};

export default function App() {
  const [showSplash, setShowSplash] = useState(true);

  return (
    <AuthProvider>
      <SocketProvider>
        <NotificationProvider>
          {showSplash ? (
            <SplashScreen onFinish={() => setShowSplash(false)} />
          ) : (
            <Router>
              <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-['Plus_Jakarta_Sans',sans-serif]">
                <Navbar />
                <IncomingCallBanner />
                <main className="page-shell flex-1 pb-16 md:pb-0">
                  <Routes>
                    <Route
                      path="/"
                      element={
                        <ProtectedRoute>
                          <Dashboard />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="/dashboard"
                      element={
                        <ProtectedRoute>
                          <Dashboard />
                        </ProtectedRoute>
                      }
                    />
                    <Route path="/login" element={<Login />} />
                    <Route path="/register" element={<Register />} />
                    
                    <Route
                      path="/explore"
                      element={
                        <ProtectedRoute>
                          <Explore />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="/notes"
                      element={
                        <ProtectedRoute>
                          <Notes />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="/upload-note"
                      element={
                        <ProtectedRoute>
                          <UploadNote />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="/bookmarks"
                      element={
                        <ProtectedRoute>
                          <Bookmarks />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="/profile/:id?"
                      element={
                        <ProtectedRoute>
                          <Profile />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="/chat"
                      element={
                        <ProtectedRoute>
                          <Chat />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="/admin"
                      element={
                        <AdminRoute>
                          <AdminDashboard />
                        </AdminRoute>
                      }
                    />
                  </Routes>
                </main>
              </div>
            </Router>
          )}
        </NotificationProvider>
      </SocketProvider>
    </AuthProvider>
  );
}
