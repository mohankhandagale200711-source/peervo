import { useState, useEffect, useRef, useContext } from 'react';
import { SocketContext } from '../context/SocketContext';
import { AuthContext } from '../context/AuthContext';
import MessageBubble from './MessageBubble';
import { CallContext } from '../context/CallContext';
import { useToast } from '../context/ToastContext';
import CodePlaygroundModal from './CodePlaygroundModal';
import WhiteboardModal from './WhiteboardModal';
import API from '../services/api';
import { Send, Users, Sparkles, ArrowLeft, Video, Phone, Code2, Palette } from 'lucide-react';
import { getMediaUrl } from '../utils/urlHelper';

export default function ChatWindow({ activeChat, onBack, prefillPrompt, onClearPrefill }) {
  const { user } = useContext(AuthContext);
  const { startCall } = useContext(CallContext);
  const { notify } = useToast();
  const { socket, onlineUsers } = useContext(SocketContext);

  const [messages, setMessages] = useState([]);
  const [newMessage, setNewMessage] = useState('');
  const [sendError, setSendError] = useState('');
  const [messageLoadError, setMessageLoadError] = useState('');
  const [messagesLoading, setMessagesLoading] = useState(false);
  const [messageLoadAttempt, setMessageLoadAttempt] = useState(0);

  useEffect(() => {
    if (prefillPrompt) {
      setNewMessage(prefillPrompt);
      if (onClearPrefill) onClearPrefill();
    }
  }, [prefillPrompt, onClearPrefill]);
  const [isTyping, setIsTyping] = useState(false);
  const [isCodeModalOpen, setIsCodeModalOpen] = useState(false);
  const [isWhiteboardModalOpen, setIsWhiteboardModalOpen] = useState(false);

  const messagesEndRef = useRef(null);
  const messagesContainerRef = useRef(null);
  const typingTimeoutRef = useRef(null);

  useEffect(() => () => {
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
  }, []);

  const otherUser = activeChat?.isGroup
    ? null
    : activeChat?.participants?.find((p) => p._id?.toString() !== user?._id?.toString());

  const isOtherUserOnline = otherUser ? onlineUsers.some((id) => id?.toString() === otherUser._id?.toString()) : false;

  useEffect(() => {
    if (!activeChat) return;

    let cancelled = false;
    setMessagesLoading(true);
    setMessageLoadError('');
    const fetchMessages = async () => {
      try {
        const res = await API.get(`/chat/messages/${activeChat._id}`);
        if (cancelled) return;
        setMessages(res.data);

        if (socket) {
          socket.emit('join_chat', activeChat._id);
          socket.emit('mark_message_read', { chatId: activeChat._id, userId: user._id });
        }
      } catch {
        if (!cancelled) setMessageLoadError('Could not load messages. Please try again.');
      } finally {
        if (!cancelled) setMessagesLoading(false);
      }
    };

    fetchMessages();

    if (!socket) return () => { cancelled = true; };
    const handleReconnect = () => {
      socket.emit('join_chat', activeChat._id);
    };
    socket.on('connect', handleReconnect);
    return () => {
      cancelled = true;
      socket.off('connect', handleReconnect);
      if (socket.connected) socket.emit('leave_chat', activeChat._id);
    };
  }, [activeChat, socket, user, messageLoadAttempt]);

  useEffect(() => {
    if (!socket) return;

    const handleReceiveMessage = (data) => {
      const incomingChatId = data.chat?._id?.toString() || data.message?.chatId?.toString();
      if (incomingChatId === activeChat?._id?.toString()) {
        setMessages((prev) => {
          // Deduplicate: avoid adding the same message twice
          const exists = prev.some((m) => m._id?.toString() === data.message?._id?.toString());
          if (exists) return prev;
          return [...prev, data.message];
        });
        socket.emit('mark_message_read', { chatId: activeChat._id, userId: user._id });
      }
    };

    const handleMessageSent = (sentMsg) => {
      const sentChatId = sentMsg.chatId?.toString() || sentMsg.chatId;
      const activeChatId = activeChat?._id?.toString();
      if (sentChatId === activeChatId) {
        setMessages((prev) => {
          const exists = prev.some((m) => m._id?.toString() === sentMsg._id?.toString());
          if (exists) return prev;
          return [...prev, sentMsg];
        });
      }
    };

    const handleTyping = (room) => {
      if (room === activeChat?._id) setIsTyping(true);
    };

    const handleStopTyping = (room) => {
      if (room === activeChat?._id) setIsTyping(false);
    };

    const handleUpdated = ({ chatId, message }) => {
      if (chatId?.toString() === activeChat?._id?.toString()) {
        setMessages((items) => items.map((item) => item._id?.toString() === message._id?.toString() ? message : item));
      }
    };
    const handleDeleted = ({ chatId, id }) => {
      if (chatId?.toString() === activeChat?._id?.toString()) {
        setMessages((items) => items.filter((item) => item._id?.toString() !== id?.toString()));
      }
    };

    const handleReadUpdate = ({ chatId, readMessageIds = [] }) => {
      if (chatId?.toString() === activeChat?._id?.toString()) {
        const completed = new Set(readMessageIds.map((id) => id.toString()));
        setMessages((prev) =>
          prev.map((m) => completed.has(m._id?.toString())
            ? { ...m, status: 'read', readBy: activeChat.participants.map((participant) => participant._id || participant) }
            : m)
        );
      }
    };

    socket.on('receive_message', handleReceiveMessage);
    socket.on('message_sent', handleMessageSent);
    socket.on('typing', handleTyping);
    socket.on('stop_typing', handleStopTyping);
    socket.on('message_read_update', handleReadUpdate);
    socket.on('message_updated', handleUpdated);
    socket.on('message_deleted', handleDeleted);

    return () => {
      socket.off('receive_message', handleReceiveMessage);
      socket.off('message_sent', handleMessageSent);
      socket.off('typing', handleTyping);
      socket.off('stop_typing', handleStopTyping);
      socket.off('message_read_update', handleReadUpdate);
      socket.off('message_updated', handleUpdated);
      socket.off('message_deleted', handleDeleted);
    };
  }, [socket, activeChat, user]);

  useEffect(() => {
    const container = messagesContainerRef.current;
    if (container) {
      container.scrollTo({ top: container.scrollHeight, behavior: 'smooth' });
    }
  }, [messages, isTyping]);

  const handleSend = async (e) => {
    e.preventDefault();
    const trimmedText = newMessage.trim();
    if (!trimmedText || !activeChat) return;

    setNewMessage('');
    setSendError('');
    if (socket?.connected) {
      socket.emit('stop_typing', activeChat._id);
      socket.timeout(12000).emit('send_message', { chatId: activeChat._id, text: trimmedText }, (error, result) => {
        if (error || !result?.ok) {
          window.setTimeout(async () => {
            try {
              const res = await API.get(`/chat/messages/${activeChat._id}`);
              const delivered = res.data?.some((message) =>
                message.text === trimmedText &&
                message.senderId?.email !== 'ai@peervo.bot'
              );
              if (delivered) {
                setMessages(res.data);
                setSendError('');
                return;
              }
            } catch {
              // Fall through to the REST retry below.
            }

            try {
              const res = await API.post('/chat/message', {
                chatId: activeChat._id,
                text: trimmedText,
              });
              const { aiReply, ...userMessage } = res.data || {};
              setMessages((previous) => {
                const next = [...previous];
                if (userMessage?._id && !next.some((message) => message._id?.toString() === userMessage._id.toString())) {
                  next.push(userMessage);
                }
                if (aiReply?._id && !next.some((message) => message._id?.toString() === aiReply._id.toString())) {
                  next.push(aiReply);
                }
                return next;
              });
              setSendError('');
            } catch {
              setNewMessage((current) => current || trimmedText);
              setSendError(error ? 'Delivery could not be confirmed. Check the conversation before retrying.' : result?.message || 'Could not send the message.');
            }
          }, 500);
        }
      });
      return;
    }

    const isAiChat = activeChat.participants?.some((p) => p.email === 'ai@peervo.bot');
    if (isAiChat) setIsTyping(true);

    try {
      const res = await API.post('/chat/message', {
        chatId: activeChat._id,
        text: trimmedText,
      });
      const { aiReply, ...userMessage } = res.data || {};
      setMessages((prev) => {
        const next = [...prev];
        if (userMessage?._id && !next.some((m) => m._id?.toString() === userMessage._id.toString())) {
          next.push(userMessage);
        }
        if (aiReply?._id && !next.some((m) => m._id?.toString() === aiReply._id.toString())) {
          next.push(aiReply);
        }
        return next;
      });
    } catch (err) {
      console.error('Failed to send message:', err);
      setNewMessage((current) => current || trimmedText);
      setSendError('Could not confirm delivery. Check the conversation before retrying.');
    } finally {
      if (isAiChat) setIsTyping(false);
    }
  };

  const handleInputChange = (e) => {
    setNewMessage(e.target.value);
    if (!socket || !activeChat) return;

    socket.emit('typing', activeChat._id);
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = setTimeout(() => {
      socket.emit('stop_typing', activeChat._id);
    }, 2500);
  };

  const editMessage = async (id, text) => {
    try {
      const { data } = await API.put(`/chat/messages/${id}`, { text });
      setMessages((items) => items.map((item) =>
        item._id?.toString() === id?.toString() ? data.message : item
      ));
      notify('Message updated.');
      return true;
    } catch (err) { notify(err.response?.data?.message || 'Could not edit message.', 'error'); return false; }
  };
  const deleteMessage = async (id) => {
    try {
      await API.delete(`/chat/messages/${id}`);
      setMessages((items) => items.filter((item) =>
        item._id?.toString() !== id?.toString()
      ));
      notify('Message deleted.');
    } catch (err) { notify(err.response?.data?.message || 'Could not delete message.', 'error'); }
  };

  if (!activeChat) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-8 text-center bg-slate-900/50 rounded-3xl border border-slate-800 min-h-[400px]">
        <Sparkles className="w-12 h-12 text-indigo-500 mb-3 animate-pulse opacity-80" />
        <h3 className="text-xl font-bold text-white mb-1">Select a Conversation</h3>
        <p className="text-sm text-slate-400 max-w-sm">
          Pick a student profile or group team chat from the sidebar to start real-time messaging.
        </p>
      </div>
    );
  }

  return (
    <div className="flex-1 min-h-0 flex flex-col h-full bg-slate-900 border-0 sm:border border-slate-800 rounded-none sm:rounded-3xl overflow-hidden shadow-2xl">
      {/* Header */}
      <div className="p-2.5 sm:p-4 bg-slate-900/90 border-b border-slate-800 flex items-center justify-between gap-2 backdrop-blur-md">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          {/* Mobile Back Button */}
          {onBack && (
            <button
              onClick={onBack}
              className="md:hidden p-2 text-slate-300 hover:text-white hover:bg-slate-800 rounded-xl transition"
              title="Back to chats"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
          )}

          {activeChat.isGroup ? (
            <div className="w-10 h-10 rounded-2xl bg-indigo-600/20 text-indigo-400 flex items-center justify-center font-bold">
              <Users className="w-5 h-5" />
            </div>
          ) : otherUser?.profilePic ? (
            <img src={getMediaUrl(otherUser.profilePic)} alt="" className="w-10 h-10 rounded-2xl object-cover border border-indigo-500/40" onError={(e) => { e.currentTarget.style.display = 'none'; }} />
          ) : (
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-indigo-600 to-violet-500 text-white font-extrabold flex items-center justify-center text-sm shadow-md">
              {otherUser?.name?.charAt(0) || 'U'}
            </div>
          )}

          <div className="min-w-0">
            <h3 className="font-bold text-white text-sm sm:text-base truncate max-w-[34vw] sm:max-w-none">
              {activeChat.isGroup ? activeChat.chatName : otherUser?.name}
            </h3>
            <p className="text-xs text-slate-400 flex items-center gap-1.5">
              {!activeChat.isGroup && (
                <span className={`w-2 h-2 rounded-full ${isOtherUserOnline ? 'bg-emerald-500 animate-pulse' : 'bg-slate-500'}`}></span>
              )}
              {activeChat.isGroup
                ? `${activeChat.participants.length} team members`
                : isOtherUserOnline
                ? 'Online'
                : 'Offline'}
            </p>
          </div>
        </div>

        {/* Action Header Buttons: Whiteboard, Code Playground, Audio Call, Video Call */}
        <div className="flex shrink-0 items-center gap-1 sm:gap-2">
          <button
            onClick={() => setIsWhiteboardModalOpen(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-amber-300 text-xs font-bold border border-slate-700 transition"
            title="Open Collaborative Real-Time Whiteboard Canvas"
          >
            <Palette className="w-4 h-4 text-amber-400" />
            <span className="hidden lg:inline">Whiteboard</span>
          </button>

          <button
            onClick={() => setIsCodeModalOpen(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-indigo-300 text-xs font-bold border border-slate-700 transition"
            title="Open Live Code Playground"
          >
            <Code2 className="w-4 h-4 text-indigo-400" />
            <span className="hidden sm:inline">Code</span>
          </button>

          <button
            onClick={() => startCall('audio', activeChat)}
            disabled={activeChat.isGroup || !otherUser}
            className="p-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 disabled:cursor-not-allowed text-white shadow-md shadow-emerald-600/30 transition"
            title={activeChat.isGroup ? 'Audio call is available in 1-on-1 chats' : 'Start WebRTC Live Audio Voice Call'}
          >
            <Phone className="w-4 h-4" />
          </button>

          <button
            onClick={() => startCall('video', activeChat)}
            disabled={activeChat.isGroup || !otherUser}
            className="p-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 disabled:cursor-not-allowed text-white shadow-md shadow-indigo-600/30 transition"
            title={activeChat.isGroup ? 'Video call is available in 1-on-1 chats' : 'Start WebRTC Live Video Call & Screen Share'}
          >
            <Video className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Messages Feed */}
      <div ref={messagesContainerRef} className="flex-1 min-h-0 p-3 sm:p-4 overflow-y-auto space-y-2 bg-slate-950/40">
        {messagesLoading && <p className="text-center text-xs text-slate-400">Loading messages…</p>}
        {messageLoadError && <div role="alert" className="text-center text-xs text-rose-300">
          <p>{messageLoadError}</p>
          <button onClick={() => setMessageLoadAttempt((n) => n + 1)} className="mt-2 underline">Try again</button>
        </div>}
        {messages.map((msg, index) => (
          <MessageBubble
            key={msg._id || index}
            onEdit={editMessage}
            onDelete={deleteMessage}
            message={activeChat.isGroup && msg.status === 'read' &&
              !activeChat.participants.every((participant) =>
                (msg.senderId?._id || msg.senderId)?.toString() === (participant._id || participant)?.toString() ||
                msg.readBy?.some((id) => (id?._id || id)?.toString() === (participant._id || participant)?.toString()))
              ? { ...msg, status: 'delivered' } : msg}
            isOwn={(msg.senderId?._id || msg.senderId)?.toString() === user?._id?.toString()}
          />
        ))}

        {isTyping && (
          <div className="flex items-center gap-2 text-xs text-indigo-400 italic p-2 bg-slate-800/40 rounded-xl w-fit">
            <span className="animate-bounce">●</span>
            <span className="animate-bounce delay-100">●</span>
            <span className="animate-bounce delay-200">●</span>
            <span className="ml-1">typing...</span>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Message Input Form */}
      {sendError && <p role="alert" className="px-3 py-2 text-sm text-rose-300">{sendError}</p>}
      <form onSubmit={handleSend} className="p-2 sm:p-3 bg-slate-900 border-t border-slate-800 flex items-center gap-2" style={{ paddingBottom: 'calc(0.5rem + env(safe-area-inset-bottom, 0px))' }}>
        <input
          type="text"
          value={newMessage}
          onChange={handleInputChange}
          placeholder="Type a message..."
          className="flex-1 px-4 py-2.5 sm:py-3 bg-slate-800/80 border border-slate-700 rounded-2xl text-slate-100 text-sm focus:outline-none focus:border-indigo-500 transition placeholder:text-slate-500"
        />
        <button
          type="submit"
          disabled={!newMessage.trim()}
          className="p-2.5 sm:p-3 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white rounded-2xl transition duration-200 shadow-md shadow-indigo-600/30"
        >
          <Send className="w-5 h-5" />
        </button>
      </form>

      {/* Real-Time Collaborative Whiteboard Canvas Modal */}
      <WhiteboardModal
        activeChat={activeChat}
        isOpen={isWhiteboardModalOpen}
        onClose={() => setIsWhiteboardModalOpen(false)}
      />

      {/* Collaborative Live Code Playground Modal */}
      <CodePlaygroundModal
        activeChat={activeChat}
        isOpen={isCodeModalOpen}
        onClose={() => setIsCodeModalOpen(false)}
      />
    </div>
  );
}
