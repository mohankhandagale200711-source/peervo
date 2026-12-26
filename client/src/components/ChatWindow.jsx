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

  const isAiChat = !activeChat?.isGroup && otherUser?.email === 'ai@peervo.bot';
  const isOtherUserOnline = otherUser
    ? isAiChat || onlineUsers.some((id) => id?.toString() === otherUser._id?.toString())
    : false;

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
      <div className="flex-1 flex flex-col items-center justify-center p-8 text-center bg-white/90 rounded-3xl border border-line shadow-xl min-h-[400px]">
        <div className="w-16 h-16 rounded-2xl bg-primary-soft border border-primary/20 flex items-center justify-center text-primary mb-4 shadow-sm">
          <Sparkles className="w-8 h-8" />
        </div>
        <h3 className="text-xl font-extrabold text-ink mb-1.5 tracking-tight">Select a Conversation</h3>
        <p className="text-sm text-muted max-w-sm leading-relaxed">
          Choose a student, study group, or <span className="font-semibold text-primary-strong">Peervo AI</span> from the sidebar to message, share code, or start a call.
        </p>
      </div>
    );
  }

  return (
    <div className="flex-1 min-h-0 flex flex-col h-full bg-white/95 border-0 sm:border border-line rounded-none sm:rounded-3xl overflow-hidden shadow-xl">
      {/* Header */}
      <div className="px-3 py-3 sm:px-5 sm:py-3.5 bg-white border-b border-line flex items-center justify-between gap-2 shadow-sm z-10">
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          {/* Mobile Back Button */}
          {onBack && (
            <button
              onClick={onBack}
              className="md:hidden p-2 text-ink hover:bg-panel rounded-xl transition shrink-0"
              title="Back to chats"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
          )}

          <div className="relative shrink-0">
            {activeChat.isGroup ? (
              <div className="w-10 h-10 rounded-2xl bg-primary-soft border border-primary/20 text-primary flex items-center justify-center font-bold">
                <Users className="w-5 h-5" />
              </div>
            ) : isAiChat ? (
              <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-primary-strong to-cyan-600 text-white flex items-center justify-center shadow-sm">
                <Sparkles className="w-5 h-5" />
              </div>
            ) : otherUser?.profilePic ? (
              <img
                src={getMediaUrl(otherUser.profilePic)}
                alt=""
                className="w-10 h-10 rounded-2xl object-cover border border-line"
                onError={(e) => { e.currentTarget.style.display = 'none'; }}
              />
            ) : (
              <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-primary to-indigo-400 text-white font-extrabold flex items-center justify-center text-sm shadow-sm">
                {otherUser?.name?.charAt(0) || 'U'}
              </div>
            )}
            {!activeChat.isGroup && (
              <span
                className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-white ${
                  isOtherUserOnline ? 'bg-emerald-500' : 'bg-slate-300'
                }`}
              />
            )}
          </div>

          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h3 className="font-extrabold text-ink text-sm sm:text-base truncate max-w-[34vw] sm:max-w-none tracking-tight">
                {activeChat.isGroup ? activeChat.chatName : otherUser?.name}
              </h3>
              {isAiChat && (
                <span className="text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-full bg-cyan-50 text-cyan-700 border border-cyan-200 shrink-0">
                  AI Tutor
                </span>
              )}
            </div>
            <p className="text-xs text-muted flex items-center gap-1.5 font-medium">
              {activeChat.isGroup
                ? `${activeChat.participants.length} team members`
                : isAiChat
                ? 'Always available • Powered by Gemini'
                : isOtherUserOnline
                ? 'Active now'
                : 'Offline'}
            </p>
          </div>
        </div>

        {/* Action Header Buttons: Whiteboard, Code Playground, Audio Call, Video Call */}
        <div className="flex shrink-0 items-center gap-1.5">
          <button
            onClick={() => setIsWhiteboardModalOpen(true)}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-700 text-xs font-bold border border-amber-200/80 transition"
            title="Open Collaborative Real-Time Whiteboard Canvas"
          >
            <Palette className="w-4 h-4 text-amber-600" />
            <span className="hidden lg:inline">Whiteboard</span>
          </button>

          <button
            onClick={() => setIsCodeModalOpen(true)}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-primary-soft hover:bg-panel text-primary-strong text-xs font-bold border border-primary/20 transition"
            title="Open Live Code Playground"
          >
            <Code2 className="w-4 h-4 text-primary" />
            <span className="hidden sm:inline">Code</span>
          </button>

          <button
            onClick={() => startCall('audio', activeChat)}
            disabled={activeChat.isGroup || !otherUser || isAiChat}
            className="p-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 disabled:cursor-not-allowed text-white shadow-sm transition"
            title={activeChat.isGroup ? 'Audio call is available in 1-on-1 chats' : isAiChat ? 'Audio call is not available with Peervo AI' : 'Start WebRTC Live Audio Voice Call'}
          >
            <Phone className="w-4 h-4" />
          </button>

          <button
            onClick={() => startCall('video', activeChat)}
            disabled={activeChat.isGroup || !otherUser || isAiChat}
            className="p-2 rounded-xl bg-primary hover:bg-primary-strong disabled:opacity-40 disabled:cursor-not-allowed text-white shadow-sm transition"
            title={activeChat.isGroup ? 'Video call is available in 1-on-1 chats' : isAiChat ? 'Video call is not available with Peervo AI' : 'Start WebRTC Live Video Call & Screen Share'}
          >
            <Video className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Messages Feed */}
      <div
        ref={messagesContainerRef}
        className="flex-1 min-h-0 px-3 py-4 sm:px-5 overflow-y-auto bg-gradient-to-b from-surface/80 via-surface/60 to-primary-soft/50"
      >
        {messagesLoading && (
          <div className="py-10 text-center text-xs font-medium text-muted">Loading conversation…</div>
        )}
        {messageLoadError && (
          <div role="alert" className="my-4 p-4 rounded-2xl bg-rose-50 border border-rose-200 text-center text-xs text-rose-600 font-medium">
            <p>{messageLoadError}</p>
            <button onClick={() => setMessageLoadAttempt((n) => n + 1)} className="mt-2 font-bold underline">Try again</button>
          </div>
        )}
        {!messagesLoading && !messageLoadError && messages.length === 0 && (
          <div className="h-full min-h-[180px] flex flex-col items-center justify-center text-center px-4">
            <p className="text-sm font-bold text-ink">No messages yet</p>
            <p className="text-xs text-muted mt-1">
              {isAiChat ? 'Ask a coding, math, or study question to get started.' : 'Send a message to start the conversation.'}
            </p>
          </div>
        )}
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
          <div className="flex items-center gap-1.5 text-xs font-medium text-primary-strong px-3.5 py-2 my-2 bg-white border border-line rounded-2xl rounded-bl-md shadow-sm w-fit">
            <span className="w-1.5 h-1.5 rounded-full bg-primary animate-bounce" />
            <span className="w-1.5 h-1.5 rounded-full bg-primary animate-bounce [animation-delay:120ms]" />
            <span className="w-1.5 h-1.5 rounded-full bg-primary animate-bounce [animation-delay:240ms]" />
            <span className="ml-1">{isAiChat ? 'Peervo AI is thinking…' : 'typing…'}</span>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Message Input Form */}
      {sendError && (
        <div role="alert" className="px-4 py-2 bg-rose-50 border-t border-rose-200 text-xs font-medium text-rose-600">
          {sendError}
        </div>
      )}
      <form
        noValidate
        onSubmit={handleSend}
        className="p-2.5 sm:p-3.5 bg-white border-t border-line flex items-center gap-2.5"
        style={{ paddingBottom: 'calc(0.65rem + env(safe-area-inset-bottom, 0px))' }}
      >
        <div className="flex-1 flex items-center bg-surface border border-line rounded-2xl focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/15 transition px-1">
          <input
            type="text"
            maxLength={10000}
            value={newMessage}
            onChange={handleInputChange}
            placeholder={isAiChat ? 'Ask Peervo AI anything…' : 'Write a message…'}
            className="flex-1 px-3 py-2.5 sm:py-3 bg-transparent text-ink text-sm focus:outline-none placeholder:text-muted"
          />
        </div>
        <button
          type="submit"
          disabled={!newMessage.trim()}
          aria-label="Send message"
          className="p-3 bg-primary hover:bg-primary-strong disabled:opacity-45 text-white rounded-2xl transition shadow-md shrink-0"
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
