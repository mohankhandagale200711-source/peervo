import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import API from '../services/api';
import { AuthContext } from './AuthContext';
import { SocketContext } from './SocketContext';
import { mergeNotificationArrivals } from '../utils/notificationResults';

export const NotificationContext = createContext();

export const NotificationProvider = ({ children }) => {
  const { user } = useContext(AuthContext);
  const { socket } = useContext(SocketContext);
  const [notifications, setNotifications] = useState([]);
  const requestId = useRef(0);
  const sessionVersion = useRef(0);
  const arrivalSequence = useRef(0);
  const arrivals = useRef(new Map());
  const userId = user?._id;
  const unreadCount = notifications.filter((notification) => !notification.read).length;

  const fetchNotifications = useCallback(async () => {
    if (!userId) return;
    const currentRequest = ++requestId.current;
    const startedAt = arrivalSequence.current;
    try {
      const res = await API.get('/notifications');
      if (currentRequest === requestId.current) {
        const recentIds = new Set([...arrivals.current].filter(([, sequence]) => sequence > startedAt).map(([id]) => id));
        setNotifications((previous) => mergeNotificationArrivals(previous, res.data, recentIds));
        for (const [id, sequence] of arrivals.current) {
          if (sequence <= startedAt) arrivals.current.delete(id);
        }
      }
    } catch (err) {
      console.error('Error fetching notifications:', err);
    }
  }, [userId]);

  useEffect(() => {
    sessionVersion.current += 1;
    arrivals.current.clear();
    setNotifications([]);
    fetchNotifications();
    return () => { requestId.current += 1; sessionVersion.current += 1; };
  }, [fetchNotifications]);

  useEffect(() => {
    if (!socket) return;

    const handleNewNotif = (newNotif) => {
      arrivals.current.set(newNotif._id?.toString(), ++arrivalSequence.current);
      setNotifications((prev) => {
        const exists = prev.some((n) => n._id?.toString() === newNotif._id?.toString());
        if (exists) return prev;
        return [newNotif, ...prev];
      });
    };

    const handleUpdated = () => {
      fetchNotifications();
    };

    socket.on('notification_received', handleNewNotif);
    socket.on('notifications_updated', handleUpdated);

    return () => {
      socket.off('notification_received', handleNewNotif);
      socket.off('notifications_updated', handleUpdated);
    };
  }, [socket, fetchNotifications]);

  const markAsRead = async (id) => {
    const version = sessionVersion.current;
    try {
      await API.put(`/notifications/${id}/read`);
      if (version !== sessionVersion.current) return;
      setNotifications((prev) =>
        prev.map((n) => (n._id?.toString() === id?.toString() ? { ...n, read: true } : n))
      );
      fetchNotifications();
    } catch (err) {
      console.error('Failed to mark notification read:', err);
    }
  };

  const markAllAsRead = async () => {
    const version = sessionVersion.current;
    const visibleIds = new Set(notifications.map((item) => item._id?.toString()));
    try {
      await API.put('/notifications/read-all');
      if (version !== sessionVersion.current) return;
      setNotifications((prev) => prev.map((n) => visibleIds.has(n._id?.toString()) ? { ...n, read: true } : n));
      fetchNotifications();
    } catch (err) {
      console.error('Failed to mark all read:', err);
    }
  };

  return (
    <NotificationContext.Provider
      value={{
        notifications,
        unreadCount,
        markAsRead,
        markAllAsRead,
        refreshNotifications: fetchNotifications,
      }}
    >
      {children}
    </NotificationContext.Provider>
  );
};
