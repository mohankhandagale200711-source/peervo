import { useState, useEffect, useRef, useContext, useCallback } from 'react';
import { SocketContext } from '../context/SocketContext';
import { takeCallIceCandidates, matchesCallChat } from '../utils/callIceBuffer';
import { AuthContext } from '../context/AuthContext';
import { Video, VideoOff, Mic, MicOff, Monitor, PhoneOff, Sparkles, X, PhoneCall, AlertCircle } from 'lucide-react';

export default function VideoCallModal({ activeChat, isOpen, onClose, incomingCall, onCallHandled }) {
  const { user } = useContext(AuthContext);
  const { socket } = useContext(SocketContext);

  const [stream, setStream] = useState(null);
  const [remoteStream, setRemoteStream] = useState(null);
  const [remotePlaybackBlocked, setRemotePlaybackBlocked] = useState(false);
  const [receivingCall, setReceivingCall] = useState(false);
  const [caller, setCaller] = useState('');
  const [callerName, setCallerName] = useState('');
  const [callerSignal, setCallerSignal] = useState(null);
  const [callAccepted, setCallAccepted] = useState(false);
  const [callEnded, setCallEnded] = useState(false);
  const [isAudioMuted, setIsAudioMuted] = useState(false);
  const [isVideoOff, setIsVideoOff] = useState(false);
  const [isScreenSharing, setIsScreenSharing] = useState(false);
  const [callError, setCallError] = useState('');

  const myVideoRef = useRef(null);
  const userVideoRef = useRef(null);
  const streamRef = useRef(null);
  const remoteStreamRef = useRef(null);
  const peerConnectionRef = useRef(null);
  const pendingCandidatesRef = useRef([]);
  const callChatIdRef = useRef(null);
  const remoteUserIdRef = useRef(null);
  const screenStreamRef = useRef(null);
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
          socketRef.current?.emit('end_call', { to: remoteUserIdRef.current, chatId: callChatIdRef.current });
        }
        peerConnectionRef.current?.close();
        streamRef.current?.getTracks().forEach((track) => track.stop());
        screenStreamRef.current?.getTracks().forEach((track) => track.stop());
      });
    };
  }, []);

  useEffect(() => {
    if (!incomingCall) return;
    for (const candidate of takeCallIceCandidates('video')) {
      if (!pendingCandidatesRef.current.some((item) => JSON.stringify(item) === JSON.stringify(candidate))) {
        pendingCandidatesRef.current.push(candidate);
      }
    }
    setCallEnded(false);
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

  // Configuration for WebRTC ICE Servers (STUN)
  const rtcConfig = {
    iceServers: [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' },
      { urls: 'stun:stun2.l.google.com:19302' },
      { urls: 'stun:stun3.l.google.com:19302' },
    ],
  };

  const handleRemoteTrack = (event) => {
    const incomingStream = remoteStreamRef.current || new MediaStream();
    if (event.streams?.[0]) {
      event.streams[0].getTracks().forEach((track) => {
        if (!incomingStream.getTracks().some((t) => t.id === track.id)) {
          incomingStream.addTrack(track);
        }
      });
    } else if (event.track && !incomingStream.getTracks().some((t) => t.id === event.track.id)) {
      incomingStream.addTrack(event.track);
    }

    remoteStreamRef.current = incomingStream;
    setRemoteStream(new MediaStream(incomingStream.getTracks()));
    attachVideo(userVideoRef.current, incomingStream, true);
  };

  const monitorPeerConnection = (peer) => {
    peer.onconnectionstatechange = () => {
      if (peer.connectionState === 'failed') {
        setCallError('Peer connection failed. The network may require a TURN relay to connect.');
      }
    };
  };

  const attachVideo = useCallback((videoElement, mediaStream, isRemote = false) => {
    if (!videoElement || !mediaStream) return;
    if (videoElement.srcObject !== mediaStream) {
      videoElement.srcObject = mediaStream;
    }

    const playback = videoElement.play();
    if (isRemote && playback?.then) {
      playback
        .then(() => {
          if (!videoElement.muted) setRemotePlaybackBlocked(false);
        })
        .catch((err) => {
          if (err.name === 'AbortError') return;
          // Autoplay with sound was blocked; mute to let video render immediately and offer unmute button
          videoElement.muted = true;
          setRemotePlaybackBlocked(true);
          videoElement.play().catch(() => undefined);
        });
    }
  }, []);

  const attachStreams = useCallback(() => {
    attachVideo(myVideoRef.current, streamRef.current);
    attachVideo(userVideoRef.current, remoteStreamRef.current, true);
  }, [attachVideo]);

  useEffect(() => {
    attachStreams();
  }, [isOpen, callAccepted, receivingCall, stream, remoteStream, attachStreams]);

  useEffect(() => {
    if (isOpen) {
      setCallEnded(false);
      setCallError('');
    }
  }, [isOpen]);

  const flushPendingCandidates = useCallback(async (peer) => {
    while (pendingCandidatesRef.current.length > 0) {
      const candidate = pendingCandidatesRef.current.shift();
      try {
        await peer.addIceCandidate(new RTCIceCandidate(candidate));
      } catch (err) {
        console.error('Error flushing queued ICE candidate:', err);
      }
    }
  }, []);

  const cleanupCall = useCallback((notifyRemote = true) => {
    mediaRequestRef.current += 1;
    setCallEnded(true);
    if (notifyRemote && socket && remoteUserIdRef.current && callChatIdRef.current) {
      socket.emit('end_call', { to: remoteUserIdRef.current, chatId: callChatIdRef.current });
    }
    if (peerConnectionRef.current) {
      peerConnectionRef.current.close();
      peerConnectionRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (screenStreamRef.current) {
      screenStreamRef.current.getTracks().forEach((track) => track.stop());
      screenStreamRef.current = null;
    }
    remoteStreamRef.current = null;
    if (userVideoRef.current) {
      userVideoRef.current.srcObject = null;
      userVideoRef.current.muted = false;
    }
    if (myVideoRef.current) {
      myVideoRef.current.srcObject = null;
    }
    setRemoteStream(null);
    setRemotePlaybackBlocked(false);
    pendingCandidatesRef.current = [];
    remoteUserIdRef.current = null;
    callChatIdRef.current = null;
    setStream(null);
    setCallAccepted(false);
    setReceivingCall(false);
    setIsScreenSharing(false);
    setIsAudioMuted(false);
    setIsVideoOff(false);
    setCallError('');
    onClose();
  }, [socket, onClose]);

  useEffect(() => {
    if (!socket) return;

    const handleCallAccepted = async (signal) => {
      if (!matchesCallChat(signal, callChatIdRef.current)) return;
      setCallAccepted(true);
      if (peerConnectionRef.current && signal) {
        try {
          await peerConnectionRef.current.setRemoteDescription(new RTCSessionDescription(signal));
          await flushPendingCandidates(peerConnectionRef.current);
        } catch (err) {
          console.error('Error setting remote description:', err);
          setCallError('Failed to connect video stream with peer.');
        }
      }
    };

    const handleIceCandidate = async (candidate) => {
      if (!candidate) return;
      if (!matchesCallChat(candidate, callChatIdRef.current)) return;
      const peer = peerConnectionRef.current;
      if (peer && peer.remoteDescription) {
        try {
          await peer.addIceCandidate(new RTCIceCandidate(candidate));
        } catch (err) {
          console.error('Error adding ICE candidate:', err);
        }
      } else {
        pendingCandidatesRef.current.push(candidate);
      }
    };

    const handleCallEnded = (data) => {
      if (callChatIdRef.current && data?.chatId?.toString() === callChatIdRef.current.toString()) cleanupCall(false);
    };

    socket.on('call_accepted', handleCallAccepted);
    socket.on('ice_candidate', handleIceCandidate);
    socket.on('call_ended', handleCallEnded);

    return () => {
      socket.off('call_accepted', handleCallAccepted);
      socket.off('ice_candidate', handleIceCandidate);
      socket.off('call_ended', handleCallEnded);
    };
  }, [socket, cleanupCall, flushPendingCandidates]);

  // Start Local Media Stream (Camera & Mic, with audio-only fallback if no webcam is free)
  const startLocalStream = async () => {
    const request = ++mediaRequestRef.current;
    if (!navigator.mediaDevices?.getUserMedia) {
      setCallError('Camera and microphone access requires HTTPS or localhost.');
      return null;
    }
    try {
      const currentStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
      if (!mountedRef.current || request !== mediaRequestRef.current) {
        currentStream.getTracks().forEach((track) => track.stop());
        return null;
      }
      streamRef.current = currentStream;
      setStream(currentStream);
      if (myVideoRef.current) {
        myVideoRef.current.srcObject = currentStream;
      }
      return currentStream;
    } catch (err) {
      if (err.name === 'NotFoundError' || err.name === 'NotReadableError' || err.name === 'OverconstrainedError') {
        try {
          const audioOnlyStream = await navigator.mediaDevices.getUserMedia({ video: false, audio: true });
          if (!mountedRef.current || request !== mediaRequestRef.current) {
            audioOnlyStream.getTracks().forEach((track) => track.stop());
            return null;
          }
          streamRef.current = audioOnlyStream;
          setStream(audioOnlyStream);
          setIsVideoOff(true);
          setCallError('Camera unavailable — joined call with audio only.');
          return audioOnlyStream;
        } catch (audioErr) {
          console.error('Failed to access microphone fallback:', audioErr);
        }
      }
      console.error('Failed to access camera/mic:', err);
      setCallError('Could not access camera/microphone. Please allow browser permissions and try again.');
      return null;
    }
  };

  // Initiate Call
  const callStudent = async () => {
    if (!otherUser || !socket) return;
    setCallError('');
    setCallEnded(false);
    callChatIdRef.current = activeChat._id;
    remoteUserIdRef.current = otherUser._id;

    const mediaStream = await startLocalStream();
    if (!mediaStream) return;

    const peer = new RTCPeerConnection(rtcConfig);
    peerConnectionRef.current = peer;

    mediaStream.getTracks().forEach((track) => peer.addTrack(track, mediaStream));

    peer.ontrack = handleRemoteTrack;
    monitorPeerConnection(peer);

    peer.onicecandidate = (event) => {
      if (event.candidate) {
        socket.emit('ice_candidate', {
          to: remoteUserIdRef.current,
          candidate: event.candidate,
          chatId: callChatIdRef.current,
        });
      }
    };

    const offer = await peer.createOffer();
    await peer.setLocalDescription(offer);

    socket.emit('call_user', {
      userToCall: otherUser._id,
      signalData: offer,
      from: user._id,
      name: user.name,
      chatId: activeChat._id,
    });
  };

  // Answer Incoming Call
  const answerCall = async () => {
    setCallError('');
    setCallEnded(false);
    const mediaStream = await startLocalStream();
    if (!mediaStream) return;

    setCallAccepted(true);
    setReceivingCall(false);

    const peer = new RTCPeerConnection(rtcConfig);
    peerConnectionRef.current = peer;

    mediaStream.getTracks().forEach((track) => peer.addTrack(track, mediaStream));

    peer.ontrack = handleRemoteTrack;
    monitorPeerConnection(peer);

    peer.onicecandidate = (event) => {
      if (event.candidate) {
        socket.emit('ice_candidate', {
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

      socket.emit('answer_call', { to: caller, signal: answer, chatId: callChatIdRef.current });
    }
  };

  // Toggle Mute Audio
  const toggleMute = () => {
    if (streamRef.current) {
      streamRef.current.getAudioTracks().forEach((track) => (track.enabled = !track.enabled));
      setIsAudioMuted((prev) => !prev);
    }
  };

  // Toggle Video Camera
  const toggleVideo = () => {
    if (streamRef.current) {
      streamRef.current.getVideoTracks().forEach((track) => (track.enabled = !track.enabled));
      setIsVideoOff((prev) => !prev);
    }
  };

  // Toggle Screen Sharing
  const toggleScreenShare = async () => {
    if (!isScreenSharing) {
      const request = mediaRequestRef.current;
      try {
        const screenStream = await navigator.mediaDevices.getDisplayMedia({ video: true });
        if (!mountedRef.current || request !== mediaRequestRef.current) {
          screenStream.getTracks().forEach((track) => track.stop());
          return;
        }
        screenStreamRef.current = screenStream;
        const videoTrack = screenStream.getVideoTracks()[0];

        if (peerConnectionRef.current) {
          const sender = peerConnectionRef.current.getSenders().find((s) => s.track?.kind === 'video');
          if (sender) await sender.replaceTrack(videoTrack);
        }

        if (myVideoRef.current) myVideoRef.current.srcObject = screenStream;

        videoTrack.onended = () => {
          stopScreenShare();
        };

        setIsScreenSharing(true);
      } catch (err) {
        console.error('Screen sharing error:', err);
      }
    } else {
      stopScreenShare();
    }
  };

  const stopScreenShare = () => {
    const screenTrack = screenStreamRef.current?.getVideoTracks()[0];
    if (screenTrack) screenTrack.onended = null;
    if (screenStreamRef.current) {
      screenStreamRef.current.getTracks().forEach((track) => track.stop());
      screenStreamRef.current = null;
    }
    if (streamRef.current && peerConnectionRef.current) {
      const videoTrack = streamRef.current.getVideoTracks()[0];
      const sender = peerConnectionRef.current.getSenders().find((s) => s.track?.kind === 'video');
      if (sender && videoTrack) sender.replaceTrack(videoTrack);
      if (myVideoRef.current) myVideoRef.current.srcObject = streamRef.current;
    }
    setIsScreenSharing(false);
  };

  // End Call & Cleanup
  const leaveCall = () => {
    cleanupCall(true);
  };

  if (!isOpen && !receivingCall && !callAccepted) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-start sm:items-center justify-center overflow-y-auto p-2 sm:p-4">
      <div className="bg-slate-900 border border-slate-800 w-full max-w-4xl max-h-[calc(100dvh-1rem)] rounded-2xl sm:rounded-3xl p-4 sm:p-6 shadow-2xl relative flex flex-col justify-between overflow-y-auto">
        {/* Modal Header */}
        <div className="flex items-center justify-between border-b border-slate-800/80 pb-4 mb-4">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-indigo-600/20 text-indigo-400 flex items-center justify-center">
              <Video className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-extrabold text-white text-base">
                WebRTC Live Video & Pair Programming
              </h3>
              <p className="text-xs text-slate-400">
                {otherUser ? `Calling ${otherUser.name}` : callerName ? `Call with ${callerName}` : 'Peer-to-Peer Stream'}
              </p>
            </div>
          </div>

          <button onClick={leaveCall} className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Error Banner */}
        {callError && (
          <div className="mb-4 p-3 bg-rose-500/10 border border-rose-500/30 rounded-2xl text-rose-300 text-xs font-semibold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 flex-shrink-0" />
            <span>{callError}</span>
          </div>
        )}

        {/* Incoming Call Notification */}
        {receivingCall && !callAccepted && (
          <div className="bg-indigo-600/20 border border-indigo-500/40 p-4 rounded-2xl flex items-center justify-between mb-4 animate-bounce">
            <div className="flex items-center gap-3">
              <PhoneCall className="w-6 h-6 text-indigo-400 animate-pulse" />
              <div>
                <p className="text-sm font-bold text-white">{callerName} is calling you...</p>
                <p className="text-xs text-indigo-300">Click Answer to start live video pair programming</p>
              </div>
            </div>
            <button
              onClick={answerCall}
              className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-xl shadow-lg transition"
            >
              Answer Call
            </button>
          </div>
        )}

        {/* Video Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-4 flex-1 min-h-0 mb-4 sm:mb-6">
          {/* My Video Stream */}
          <div className="relative bg-slate-950 rounded-2xl overflow-hidden border border-slate-800 flex items-center justify-center min-h-[160px] sm:min-h-[220px]">
            <video playsInline muted ref={myVideoRef} autoPlay className="w-full h-full object-cover" />
            <span className="absolute bottom-3 left-3 bg-slate-900/80 backdrop-blur text-slate-200 px-3 py-1 rounded-lg text-xs font-semibold">
              You {isScreenSharing && '(Screen Sharing)'}
            </span>
          </div>

          {/* Remote Peer Video Stream */}
          <div className="relative bg-slate-950 rounded-2xl overflow-hidden border border-slate-800 flex items-center justify-center min-h-[160px] sm:min-h-[220px]">
            <video
              playsInline
              ref={userVideoRef}
              autoPlay
              className={callAccepted && !callEnded ? 'w-full h-full object-cover' : 'hidden'}
            />
            {callAccepted && !callEnded ? (
              remotePlaybackBlocked && (
                <button
                  type="button"
                  onClick={() => {
                    if (userVideoRef.current) {
                      userVideoRef.current.muted = false;
                      attachVideo(userVideoRef.current, remoteStreamRef.current, true);
                    }
                  }}
                  className="absolute top-3 right-3 px-3 py-1.5 rounded-xl bg-indigo-600/90 hover:bg-indigo-500 text-white text-xs font-semibold shadow-lg"
                >
                  Tap to unmute audio
                </button>
              )
            ) : (
              <div className="text-center p-6 text-slate-500">
                <Sparkles className="w-10 h-10 mx-auto mb-2 opacity-40 animate-pulse" />
                <p className="text-xs">Waiting for peer video stream...</p>
              </div>
            )}
            {callAccepted && (
              <span className="absolute bottom-3 left-3 bg-slate-900/80 backdrop-blur text-slate-200 px-3 py-1 rounded-lg text-xs font-semibold">
                {otherUser?.name || callerName || 'Peer'}
              </span>
            )}
          </div>
        </div>

        {/* Video Call Controls Bar */}
        <div className="flex items-center justify-center gap-3 pt-3 border-t border-slate-800">
          {!callAccepted && !stream && !receivingCall && (
            <button
              onClick={callStudent}
              disabled={!otherUser || !socket?.connected}
              className="flex items-center gap-2 px-6 py-3 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white font-bold rounded-2xl shadow-lg shadow-indigo-600/30 transition"
            >
              <Video className="w-4 h-4" /> Start Video Stream
            </button>
          )}

          {stream && (
            <>
              <button
                onClick={toggleMute}
                className={`p-3.5 rounded-2xl transition ${
                  isAudioMuted ? 'bg-rose-600 text-white' : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                }`}
                title={isAudioMuted ? 'Unmute Mic' : 'Mute Mic'}
              >
                {isAudioMuted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
              </button>

              <button
                onClick={toggleVideo}
                className={`p-3.5 rounded-2xl transition ${
                  isVideoOff ? 'bg-rose-600 text-white' : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                }`}
                title={isVideoOff ? 'Turn Camera On' : 'Turn Camera Off'}
              >
                {isVideoOff ? <VideoOff className="w-5 h-5" /> : <Video className="w-5 h-5" />}
              </button>

              <button
                onClick={toggleScreenShare}
                className={`p-3.5 rounded-2xl transition ${
                  isScreenSharing ? 'bg-indigo-600 text-white shadow-lg' : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                }`}
                title={isScreenSharing ? 'Stop Screen Share' : 'Share Screen'}
              >
                <Monitor className="w-5 h-5" />
              </button>

              <button
                onClick={leaveCall}
                className="p-3.5 rounded-2xl bg-rose-600 hover:bg-rose-500 text-white font-bold transition shadow-lg"
                title="End Call"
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
