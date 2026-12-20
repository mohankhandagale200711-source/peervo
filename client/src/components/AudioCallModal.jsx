import { useState, useEffect, useRef, useContext, useCallback } from 'react';
import { SocketContext } from '../context/SocketContext';
import { AuthContext } from '../context/AuthContext';
import { Phone, PhoneOff, Mic, MicOff, Volume2, VolumeX, X, PhoneCall, AlertCircle } from 'lucide-react';
import { getMediaUrl } from '../utils/urlHelper';
import { takeCallIceCandidates, matchesCallChat } from '../utils/callIceBuffer';

export default function AudioCallModal({ activeChat, isOpen, onClose, incomingCall, onCallHandled }) {
  const { user } = useContext(AuthContext);
  const { socket } = useContext(SocketContext);

  const [stream, setStream] = useState(null);
  const [receivingCall, setReceivingCall] = useState(false);
  const [caller, setCaller] = useState('');
  const [callerName, setCallerName] = useState('');
  const [callerSignal, setCallerSignal] = useState(null);
  const [callAccepted, setCallAccepted] = useState(false);
  const [isAudioMuted, setIsAudioMuted] = useState(false);
  const [isSpeakerMuted, setIsSpeakerMuted] = useState(false);
  const [callError, setCallError] = useState('');

  const remoteAudioRef = useRef(null);
  const streamRef = useRef(null);
  const remoteStreamRef = useRef(null);
  const peerConnectionRef = useRef(null);
  const pendingCandidatesRef = useRef([]);
  const callChatIdRef = useRef(null);
  const remoteUserIdRef = useRef(null);
  const socketRef = useRef(socket);
  const mountedRef = useRef(false);
  const mediaRequestRef = useRef(0);
  socketRef.current = socket;

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      queueMicrotask(() => {
        if (mountedRef.current) return;
        if (remoteUserIdRef.current && callChatIdRef.current) {
          socketRef.current?.emit('end_call_audio', { to: remoteUserIdRef.current, chatId: callChatIdRef.current });
        }
        peerConnectionRef.current?.close();
        streamRef.current?.getTracks().forEach((track) => track.stop());
      });
    };
  }, []);

  useEffect(() => {
    if (!incomingCall) return;
    for (const candidate of takeCallIceCandidates('audio')) {
      if (!pendingCandidatesRef.current.some((item) => JSON.stringify(item) === JSON.stringify(candidate))) {
        pendingCandidatesRef.current.push(candidate);
      }
    }
    setCallError('');
    setReceivingCall(true);
    setCaller(incomingCall.from);
    setCallerName(incomingCall.name);
    setCallerSignal(incomingCall.signal);
    callChatIdRef.current = incomingCall.chatId;
    remoteUserIdRef.current = incomingCall.from;
    window.dispatchEvent(new Event('peervo_call_handled'));
    onCallHandled?.();
  }, [incomingCall, onCallHandled]);

  const otherUser = activeChat?.isGroup
    ? null
    : activeChat?.participants?.find((p) => p._id?.toString() !== user?._id?.toString());

  const rtcConfig = {
    iceServers: [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' },
      { urls: 'stun:stun2.l.google.com:19302' },
      { urls: 'stun:stun3.l.google.com:19302' },
    ],
  };

  const monitorPeerConnection = (peer) => {
    peer.onconnectionstatechange = () => {
      if (peer.connectionState === 'failed') {
        setCallError('Audio connection failed. The network may require a TURN relay to connect.');
      }
    };
  };

  useEffect(() => {
    if (remoteAudioRef.current && remoteStreamRef.current) {
      remoteAudioRef.current.srcObject = remoteStreamRef.current;
    }
  }, [isOpen, callAccepted, receivingCall]);

  useEffect(() => {
    if (isOpen) {
      setCallError('');
    }
  }, [isOpen]);

  const flushPendingCandidates = useCallback(async (peer) => {
    while (pendingCandidatesRef.current.length > 0) {
      const candidate = pendingCandidatesRef.current.shift();
      try {
        await peer.addIceCandidate(new RTCIceCandidate(candidate));
      } catch (err) {
        console.error('Error flushing queued audio ICE candidate:', err);
      }
    }
  }, []);

  const cleanupCall = useCallback((notifyRemote = true) => {
    mediaRequestRef.current += 1;
    if (notifyRemote && socket && remoteUserIdRef.current && callChatIdRef.current) {
      socket.emit('end_call_audio', { to: remoteUserIdRef.current, chatId: callChatIdRef.current });
    }
    if (peerConnectionRef.current) {
      peerConnectionRef.current.close();
      peerConnectionRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    remoteStreamRef.current = null;
    pendingCandidatesRef.current = [];
    remoteUserIdRef.current = null;
    callChatIdRef.current = null;
    setStream(null);
    setCallAccepted(false);
    setReceivingCall(false);
    setIsAudioMuted(false);
    setIsSpeakerMuted(false);
    setCallError('');
    onClose();
  }, [socket, onClose]);

  useEffect(() => {
    if (!socket) return;

    const handleAcceptedAudio = async (signal) => {
      if (!matchesCallChat(signal, callChatIdRef.current)) return;
      setCallAccepted(true);
      if (peerConnectionRef.current && signal) {
        try {
          await peerConnectionRef.current.setRemoteDescription(new RTCSessionDescription(signal));
          await flushPendingCandidates(peerConnectionRef.current);
        } catch (err) {
          console.error('Error setting remote audio description:', err);
          setCallError('Failed to connect audio stream with peer.');
        }
      }
    };

    const handleIceAudio = async (candidate) => {
      if (!candidate) return;
      if (!matchesCallChat(candidate, callChatIdRef.current)) return;
      const peer = peerConnectionRef.current;
      if (peer && peer.remoteDescription) {
        try {
          await peer.addIceCandidate(new RTCIceCandidate(candidate));
        } catch (err) {
          console.error('Error adding audio ICE candidate:', err);
        }
      } else {
        pendingCandidatesRef.current.push(candidate);
      }
    };

    const handleEndedAudio = (data) => {
      if (callChatIdRef.current && data?.chatId?.toString() === callChatIdRef.current.toString()) cleanupCall(false);
    };

    socket.on('call_accepted_audio', handleAcceptedAudio);
    socket.on('ice_candidate_audio', handleIceAudio);
    socket.on('call_ended_audio', handleEndedAudio);

    return () => {
      socket.off('call_accepted_audio', handleAcceptedAudio);
      socket.off('ice_candidate_audio', handleIceAudio);
      socket.off('call_ended_audio', handleEndedAudio);
    };
  }, [socket, cleanupCall, flushPendingCandidates]);

  const startLocalAudioStream = async () => {
    const request = ++mediaRequestRef.current;
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        setCallError('Microphone access requires HTTPS or localhost.');
        return null;
      }
      const audioStream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
      if (!mountedRef.current || request !== mediaRequestRef.current) {
        audioStream.getTracks().forEach((track) => track.stop());
        return null;
      }
      streamRef.current = audioStream;
      setStream(audioStream);
      return audioStream;
    } catch (err) {
      console.error('Failed to access microphone:', err);
      setCallError('Could not access microphone. Please allow browser permissions and try again.');
      return null;
    }
  };

  const callStudentAudio = async () => {
    if (!otherUser || !socket) return;
    setCallError('');
    callChatIdRef.current = activeChat._id;
    remoteUserIdRef.current = otherUser._id;

    const mediaStream = await startLocalAudioStream();
    if (!mediaStream) return;

    const peer = new RTCPeerConnection(rtcConfig);
    peerConnectionRef.current = peer;
    monitorPeerConnection(peer);

    mediaStream.getTracks().forEach((track) => peer.addTrack(track, mediaStream));

    peer.ontrack = (event) => {
      const incomingStream = event.streams[0] || new MediaStream([event.track]);
      remoteStreamRef.current = incomingStream;
      if (remoteAudioRef.current) {
        remoteAudioRef.current.srcObject = incomingStream;
      }
    };

    peer.onicecandidate = (event) => {
      if (event.candidate) {
        socket.emit('ice_candidate_audio', {
          to: remoteUserIdRef.current,
          candidate: event.candidate,
          chatId: callChatIdRef.current,
        });
      }
    };

    const offer = await peer.createOffer();
    await peer.setLocalDescription(offer);

    socket.emit('call_user_audio', {
      userToCall: otherUser._id,
      signalData: offer,
      from: user._id,
      name: user.name,
      chatId: activeChat._id,
    });
  };

  const answerAudioCall = async () => {
    setCallError('');
    const mediaStream = await startLocalAudioStream();
    if (!mediaStream) return;

    setCallAccepted(true);
    setReceivingCall(false);

    const peer = new RTCPeerConnection(rtcConfig);
    peerConnectionRef.current = peer;
    monitorPeerConnection(peer);

    mediaStream.getTracks().forEach((track) => peer.addTrack(track, mediaStream));

    peer.ontrack = (event) => {
      const incomingStream = event.streams[0] || new MediaStream([event.track]);
      remoteStreamRef.current = incomingStream;
      if (remoteAudioRef.current) {
        remoteAudioRef.current.srcObject = incomingStream;
      }
    };

    peer.onicecandidate = (event) => {
      if (event.candidate) {
        socket.emit('ice_candidate_audio', {
          to: caller,
          candidate: event.candidate,
          chatId: callChatIdRef.current,
        });
      }
    };

    if (callerSignal) {
      await peer.setRemoteDescription(new RTCSessionDescription(callerSignal));
      await flushPendingCandidates(peer);
      const answer = await peer.createAnswer();
      await peer.setLocalDescription(answer);

      socket.emit('answer_call_audio', { to: caller, signal: answer, chatId: callChatIdRef.current });
    }
  };

  const toggleMute = () => {
    if (streamRef.current) {
      streamRef.current.getAudioTracks().forEach((track) => (track.enabled = !track.enabled));
      setIsAudioMuted((prev) => !prev);
    }
  };

  const toggleSpeaker = () => {
    if (remoteAudioRef.current) {
      remoteAudioRef.current.muted = !isSpeakerMuted;
      setIsSpeakerMuted((prev) => !prev);
    }
  };

  const leaveCall = () => {
    cleanupCall(true);
  };

  if (!isOpen && !receivingCall && !callAccepted) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-start sm:items-center justify-center overflow-y-auto p-2 sm:p-4">
      {/* Hidden Audio Output Tag */}
      <audio ref={remoteAudioRef} autoPlay />

      <div className="bg-slate-900 border border-slate-800 w-full max-w-md max-h-[calc(100dvh-1rem)] rounded-2xl sm:rounded-3xl p-4 sm:p-6 shadow-2xl relative flex flex-col justify-between items-center overflow-y-auto">
        {/* Header */}
        <div className="w-full flex items-center justify-between border-b border-slate-800 pb-3 mb-4">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-emerald-600/20 text-emerald-400 flex items-center justify-center">
              <Phone className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-extrabold text-white text-sm">
                WebRTC Audio Call
              </h3>
              <p className="text-[11px] text-slate-400">High-Definition Voice Stream</p>
            </div>
          </div>

          <button onClick={leaveCall} className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Error Banner */}
        {callError && (
          <div className="w-full mb-4 p-3 bg-rose-500/10 border border-rose-500/30 rounded-2xl text-rose-300 text-xs font-semibold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 flex-shrink-0" />
            <span>{callError}</span>
          </div>
        )}

        {/* Incoming Call Alert */}
        {receivingCall && !callAccepted && (
          <div className="w-full bg-emerald-600/20 border border-emerald-500/40 p-4 rounded-2xl flex items-center justify-between mb-4 animate-bounce">
            <div className="flex items-center gap-3">
              <PhoneCall className="w-6 h-6 text-emerald-400 animate-pulse" />
              <div>
                <p className="text-xs font-bold text-white">{callerName} is calling...</p>
                <p className="text-[10px] text-emerald-300">Incoming Audio Call</p>
              </div>
            </div>
            <button
              onClick={answerAudioCall}
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs rounded-xl shadow-lg transition"
            >
              Answer
            </button>
          </div>
        )}

        {/* Voice Activity Pulse Avatar */}
        <div className="flex flex-col items-center justify-center my-6">
          <div className="relative">
            <div className={`absolute -inset-3 bg-gradient-to-r from-emerald-500 to-teal-500 rounded-full blur opacity-40 ${callAccepted ? 'animate-ping' : ''}`}></div>
            {otherUser?.profilePic ? (
              <img
                src={getMediaUrl(otherUser.profilePic)}
                alt=""
                className="w-24 h-24 rounded-full object-cover border-4 border-slate-800 relative z-10 shadow-2xl"
              />
            ) : (
              <div className="w-24 h-24 rounded-full bg-gradient-to-tr from-emerald-600 to-teal-600 flex items-center justify-center text-white font-extrabold text-2xl border-4 border-slate-800 relative z-10 shadow-2xl">
                {(otherUser?.name || callerName || 'U').charAt(0)}
              </div>
            )}
          </div>

          <h4 className="text-lg font-extrabold text-white mt-4">{otherUser?.name || callerName || 'Student Peer'}</h4>
          <p className="text-xs text-emerald-400 font-semibold mt-1 flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
            {callAccepted ? 'Voice Call Connected' : receivingCall ? 'Incoming Audio Call...' : stream ? 'Ringing...' : 'Ready to Call'}
          </p>
        </div>

        {/* Action Controls */}
        <div className="flex items-center justify-center gap-4 w-full pt-4 border-t border-slate-800">
          {!callAccepted && !stream && !receivingCall && (
            <button
              onClick={callStudentAudio}
              disabled={!otherUser || !socket?.connected}
              className="flex items-center gap-2 px-6 py-3 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-bold text-xs rounded-2xl shadow-lg shadow-emerald-600/30 transition"
            >
              <Phone className="w-4 h-4" /> Start Audio Call
            </button>
          )}

          {stream && (
            <>
              <button
                onClick={toggleMute}
                className={`p-3.5 rounded-2xl transition ${
                  isAudioMuted ? 'bg-rose-600 text-white' : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                }`}
                title={isAudioMuted ? 'Unmute Microphone' : 'Mute Microphone'}
              >
                {isAudioMuted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
              </button>

              <button
                onClick={toggleSpeaker}
                className={`p-3.5 rounded-2xl transition ${
                  isSpeakerMuted ? 'bg-amber-600 text-white' : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                }`}
                title={isSpeakerMuted ? 'Unmute Audio' : 'Mute Audio'}
              >
                {isSpeakerMuted ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
              </button>

              <button
                onClick={leaveCall}
                className="p-3.5 rounded-2xl bg-rose-600 hover:bg-rose-500 text-white font-bold transition shadow-lg"
                title="End Audio Call"
              >
                <PhoneOff className="w-5 h-5" />
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
