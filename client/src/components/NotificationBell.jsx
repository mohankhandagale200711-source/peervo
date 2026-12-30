import { useState, useContext, useRef, useEffect } from 'react';
import { Bell, Star, MessageSquare, CheckCheck, FileText } from 'lucide-react';
import { NotificationContext } from '../context/NotificationContext';
import { useNavigate } from 'react-router-dom';
import { getMediaUrl } from '../utils/urlHelper';

export default function NotificationBell({ sidebar = false }) {
  const { notifications, unreadCount, markAsRead, markAllAsRead } = useContext(NotificationContext);
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef(null);
  const navigate = useNavigate();

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleNotificationClick = (notif) => {
    if (!notif.read) markAsRead(notif._id);
    setIsOpen(false);
    if (notif.type === 'message') {
      navigate('/chat', { state: { selectedChatId: notif.itemRef?.itemId } });
    } else if (notif.itemRef?.itemType === 'project') {
      navigate(`/explore?project=${notif.itemRef.itemId}${notif.type === 'comment' ? '&comments=1' : ''}`);
    } else if (notif.itemRef?.itemType === 'note') {
      navigate(`/notes?note=${notif.itemRef.itemId}${notif.type === 'comment' ? '&comments=1' : ''}`);
    }
  };

  const handleToggleDropdown = () => {
    setIsOpen((open) => !open);
  };

  const formatNotificationTime = (value) => {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '';
    const diffMinutes = Math.max(0, Math.floor((Date.now() - date.getTime()) / 60000));
    if (diffMinutes < 1) return 'Just now';
    if (diffMinutes < 60) return `${diffMinutes}m ago`;
    if (diffMinutes < 1440) return `${Math.floor(diffMinutes / 60)}h ago`;
    return date.toLocaleDateString([], { month: 'short', day: 'numeric' });
  };

  return (
    <div className="relative" ref={dropdownRef}>
      <button
        onClick={handleToggleDropdown}
        className={sidebar ? 'relative flex w-full items-center gap-3 px-3 py-2.5 text-sm font-semibold text-muted hover:bg-panel hover:text-ink rounded-xl transition' : 'relative p-2 text-ink hover:text-ink hover:bg-panel rounded-xl transition duration-200'}
        title="Notifications"
        aria-label="Notifications"
        aria-expanded={isOpen}
      >
        <Bell className="w-5 h-5" />
        {sidebar && <span>Notifications</span>}
        {unreadCount > 0 && (
          <span className={sidebar ? 'ml-auto bg-rose-600 text-white text-[10px] font-bold min-w-5 h-5 rounded-full flex items-center justify-center' : 'absolute -top-1 -right-1 bg-rose-500 text-white text-[10px] font-bold w-5 h-5 rounded-full flex items-center justify-center border-2 border-line animate-pulse'}>
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {isOpen && (
        <div className={`absolute ${sidebar ? 'left-full top-0 ml-3' : 'right-0 mt-3'} w-80 sm:w-96 max-w-[calc(100vw-2rem)] bg-surface border border-line rounded-2xl shadow-2xl z-50 overflow-hidden`}>
          <div className="flex items-center justify-between px-4 py-3 border-b border-line/80 bg-surface/90 backdrop-blur-md">
            <div className="flex items-center gap-2">
              <h3 className="font-semibold text-ink text-sm">Notifications</h3>
              {unreadCount > 0 && (
                <span className="bg-indigo-500/20 text-primary-strong text-xs px-2 py-0.5 rounded-full font-medium">
                  {unreadCount} unread
                </span>
              )}
            </div>
            {unreadCount > 0 && (
              <button
                onClick={markAllAsRead}
                className="text-xs text-primary-strong hover:text-primary-strong font-medium flex items-center gap-1"
              >
                <CheckCheck className="w-3.5 h-3.5" /> Mark all read
              </button>
            )}
          </div>

          <div className="max-h-80 overflow-y-auto divide-y divide-line/50">
            {notifications.length === 0 ? (
              <div className="p-8 text-center text-muted">
                <Bell className="w-8 h-8 mx-auto mb-2 text-muted opacity-50" />
                <p className="text-xs">No notifications yet</p>
              </div>
            ) : (
              notifications.map((n) => (
                <div
                  key={n._id}
                  onClick={() => handleNotificationClick(n)}
                  className={`p-3.5 flex items-start gap-3 cursor-pointer transition duration-150 ${
                    n.read ? 'bg-surface/40 hover:bg-slate-850' : 'bg-panel/60 hover:bg-panel'
                  }`}
                >
                  <div className="relative flex-shrink-0 mt-0.5">
                    {n.fromUser?.profilePic ? (
                      <img
                        src={getMediaUrl(n.fromUser.profilePic)}
                        alt=""
                        className="w-9 h-9 rounded-full object-cover border border-line"
                        onError={(e) => { e.currentTarget.style.display = 'none'; }}
                      />
                    ) : (
                      <div className="w-9 h-9 rounded-full bg-gradient-to-tr from-indigo-600 to-violet-500 flex items-center justify-center font-bold text-white text-xs shadow-inner">
                        {n.fromUser?.name?.charAt(0) || 'U'}
                      </div>
                    )}
                    <span className="absolute -bottom-1 -right-1 bg-surface rounded-full p-0.5">
                      {n.type === 'star' ? (
                        <Star className="w-3.5 h-3.5 text-amber-700 fill-amber-400" />
                      ) : n.type === 'message' ? (
                        <MessageSquare className="w-3.5 h-3.5 text-primary-strong fill-primary/20" />
                      ) : (
                        <FileText className="w-3.5 h-3.5 text-emerald-400" />
                      )}
                    </span>
                  </div>

                  <div className="flex-1 min-w-0">
                    <p className="text-xs text-ink">
                      <span className="font-semibold text-ink">{n.fromUser?.name || 'Someone'}</span>{' '}
                      {n.type === 'star'
                        ? `starred your ${n.itemRef?.itemType || 'item'}`
                        : n.type === 'message'
                        ? 'sent you a new message'
                        : 'commented on your item'}
                    </p>
                    <span className="text-[10px] text-muted mt-1 block">
                      {formatNotificationTime(n.createdAt)}
                    </span>
                  </div>

                  {!n.read && (
                    <span className="w-2 h-2 rounded-full bg-indigo-500 flex-shrink-0 mt-2"></span>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
