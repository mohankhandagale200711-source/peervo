import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { SocketContext } from './SocketContext';
import AudioCallModal from '../components/AudioCallModal';
import VideoCallModal from '../components/VideoCallModal';
import { startCallIceBuffer, bufferCallIceCandidate, takeCallIceCandidates, matchesCallChat } from '../utils/callIceBuffer';

export const CallContext = createContext(null);

export function CallProvider({ children }) {
  const { socket } = useContext(SocketContext);
  const [call, setCall] = useState(null);
  const currentCall = useRef(null);

  const updateCall = useCallback((next) => {
    currentCall.current = next;
    setCall(next);
  }, []);

  const closeCall = useCallback(() => {
    if (currentCall.current) takeCallIceCandidates(currentCall.current.type);
    updateCall(null);
  }, [updateCall]);

  const startCall = useCallback((type, chat) => {
    if (!currentCall.current && chat && ['audio', 'video'].includes(type)) {
      updateCall({ type, chat, incoming: null });
    }
  }, [updateCall]);

  useEffect(() => {
    if (!socket) {
      closeCall();
      return;
    }
    const receive = (type, data) => {
      if (currentCall.current) return;
      startCallIceBuffer(type);
      updateCall({
        type,
        chat: { _id: data.chatId, participants: [{ _id: data.from, name: data.name }] },
        incoming: data,
      });
    };
    const video = (data) => receive('video', data);
    const audio = (data) => receive('audio', data);
    const ice = (type, candidate) => {
      const active = currentCall.current;
      if (active?.type !== type) return;
      if (!matchesCallChat(candidate, active.chat._id)) return;
      bufferCallIceCandidate(type, candidate);
    };
    const videoIce = (candidate) => ice('video', candidate);
    const audioIce = (candidate) => ice('audio', candidate);
    const ended = (type, data) => {
      const active = currentCall.current;
      if (active?.type === type && active.chat._id?.toString() === data?.chatId?.toString()) closeCall();
    };
    const videoEnded = (data) => ended('video', data);
    const audioEnded = (data) => ended('audio', data);
    socket.on('call_incoming', video);
    socket.on('call_incoming_audio', audio);
    socket.on('ice_candidate', videoIce);
    socket.on('ice_candidate_audio', audioIce);
    socket.on('call_ended', videoEnded);
    socket.on('call_ended_audio', audioEnded);
    return () => {
      socket.off('call_incoming', video);
      socket.off('call_incoming_audio', audio);
      socket.off('ice_candidate', videoIce);
      socket.off('ice_candidate_audio', audioIce);
      socket.off('call_ended', videoEnded);
      socket.off('call_ended_audio', audioEnded);
    };
  }, [socket, closeCall, updateCall]);

  const Modal = call?.type === 'audio' ? AudioCallModal : VideoCallModal;
  return (
    <CallContext.Provider value={{ startCall }}>
      {children}
      {call && <Modal key={`${call.type}-${call.chat._id}`} activeChat={call.chat}
        isOpen={!call.incoming} incomingCall={call.incoming} onClose={closeCall} />}
    </CallContext.Provider>
  );
}
