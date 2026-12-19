import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import API from '../services/api';
import { AuthContext } from './AuthContext';
import { SocketContext } from './SocketContext';

export const NotificationContext = createContext();

export const NotificationProvider = ({ children }) => {
  const { user } = useContext(AuthContext);
  const { socket } = useContext(SocketContext);
  const [notifications, setNotifications] = useState([]);
  const requestId = useRef(0);
  const sessionVersion = useRef(0);
  const userId = user?._id;
  const unreadCount = notifications.filter((notification) => !notification.read).length;

  const fetchNotifications = useCallback(async () => {
    if (!userId) return;
    const currentRequest = ++requestId.current;
    try {
      const res = await API.get('/notifications');
      if (currentRequest === requestId.current) setNotifications(res.data);
    } catch (err) {
      console.error('Error fetching notifications:', err);
    }
  }, [userId]);

  useEffect(() => {
    sessionVersion.current += 1;
    setNotifications([]);
    fetchNotifications();
    return () => { requestId.current += 1; sessionVersion.current += 1; };
  }, [fetchNotifications]);

  useEffect(() => {
    if (!socket) return;

    const handleNewNotif = (newNotif) => {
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
    } catch (err) {
      console.error('Failed to mark notification read:', err);
    }
  };

  const markAllAsRead = async () => {
    const version = sessionVersion.current;
    try {
      await API.put('/notifications/read-all');
      if (version !== sessionVersion.current) return;
      setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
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
