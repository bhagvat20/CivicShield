import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { api } from '../services/api';
import { getSocket } from '../services/socket';
import { NotificationItem } from '../types';
import { useAuth } from './AuthContext';

interface NotificationContextValue {
  notifications: NotificationItem[];
  unreadCount: number;
  connected: boolean;
  refresh: () => Promise<void>;
  markAsRead: (id: string) => Promise<void>;
  markAllAsRead: () => Promise<void>;
  toasts: NotificationItem[];
  dismissToast: (id: string) => void;
}

const NotificationContext = createContext<NotificationContextValue | null>(null);

export function NotificationProvider({ children }: { children: React.ReactNode }) {
  const { user, token } = useAuth();
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [connected, setConnected] = useState(false);
  const [toasts, setToasts] = useState<NotificationItem[]>([]);

  const refresh = useCallback(async () => {
    if (!token) {
      setNotifications([]);
      setUnreadCount(0);
      return;
    }
    try {
      const res = await api.get('/notifications');
      setNotifications(res.data.data.items);
      setUnreadCount(res.data.data.unreadCount);
    } catch {
      // ignore transient errors
    }
  }, [token]);

  useEffect(() => {
    refresh();
  }, [refresh, user?._id]);

  useEffect(() => {
    if (!token || !user) {
      setConnected(false);
      return;
    }
    const interval = setInterval(() => {
      const socket = getSocket();
      setConnected(Boolean(socket?.connected));
    }, 1500);

    const socket = getSocket();
    if (!socket) return () => clearInterval(interval);

    const onConnect = () => setConnected(true);
    const onDisconnect = () => setConnected(false);
    const onNewNotification = (item: NotificationItem) => {
      setNotifications((prev) => [item, ...prev.slice(0, 49)]);
      setUnreadCount((c) => c + 1);
      setToasts((prev) => [item, ...prev.slice(0, 3)]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t._id !== item._id));
      }, 5500);
    };

    setConnected(socket.connected);
    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('notification:new', onNewNotification);

    return () => {
      clearInterval(interval);
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('notification:new', onNewNotification);
    };
  }, [token, user]);

  const markAsRead = async (id: string) => {
    await api.patch(`/notifications/${id}/read`);
    setNotifications((prev) => prev.map((n) => (n._id === id ? { ...n, isRead: true } : n)));
    setUnreadCount((c) => Math.max(0, c - 1));
  };

  const markAllAsRead = async () => {
    await api.patch('/notifications/read-all');
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    setUnreadCount(0);
  };

  const dismissToast = (id: string) => {
    setToasts((prev) => prev.filter((t) => t._id !== id));
  };

  return (
    <NotificationContext.Provider
      value={{
        notifications,
        unreadCount,
        connected,
        refresh,
        markAsRead,
        markAllAsRead,
        toasts,
        dismissToast,
      }}
    >
      {children}
    </NotificationContext.Provider>
  );
}

export function useNotifications() {
  const ctx = useContext(NotificationContext);
  if (!ctx) throw new Error('useNotifications must be used inside NotificationProvider');
  return ctx;
}
