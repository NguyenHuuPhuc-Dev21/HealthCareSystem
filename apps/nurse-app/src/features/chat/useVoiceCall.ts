import { useCallback, useEffect, useRef, useState } from 'react';
import {
  getCallConfig,
  logChatCall,
  type CallErrorEvent,
  type CallSignalEvent,
  type CallSignalKind,
} from './chat.api';

export type VoiceCallState = 'idle' | 'calling' | 'ringing' | 'connecting' | 'connected' | 'error';

interface UseVoiceCallOptions {
  bookingId: string;
  sendSignal: (payload: { callId: string; kind: CallSignalKind; payload?: unknown }) => boolean;
  onCallLogged?: () => void;
}

interface NativeWebRtcBindings {
  RTCPeerConnection: any;
  RTCSessionDescription: any;
  RTCIceCandidate: any;
  mediaDevices: any;
}

function resolveNativeWebRtc(): NativeWebRtcBindings | null {
  const g = globalThis as Record<string, any>;
  if (
    typeof g.RTCPeerConnection === 'function' &&
    typeof g.RTCSessionDescription === 'function' &&
    typeof g.RTCIceCandidate === 'function' &&
    g.navigator?.mediaDevices?.getUserMedia
  ) {
    return {
      RTCPeerConnection: g.RTCPeerConnection,
      RTCSessionDescription: g.RTCSessionDescription,
      RTCIceCandidate: g.RTCIceCandidate,
      mediaDevices: g.navigator.mediaDevices,
    };
  }
  return null;
}

function createCallId(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

/**
 * Bridge gọi thoại WebRTC trong ca cho React Native (khớp protocol useWebRtcCall trên nurse-web).
 * Khi thiết bị chưa liên kết native module react-native-webrtc, hiển thị thông báo rõ ràng thay vì crash.
 */
export function useVoiceCall({ bookingId, sendSignal, onCallLogged }: UseVoiceCallOptions) {
  const [state, setState] = useState<VoiceCallState>('idle');
  const [isMuted, setIsMuted] = useState(false);
  const [durationSec, setDurationSec] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const pcRef = useRef<any>(null);
  const localStreamRef = useRef<any>(null);
  const activeCallIdRef = useRef<string | null>(null);
  const isInitiatorRef = useRef(false);
  const connectedAtRef = useRef<number | null>(null);
  const ringTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const durationTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const stateRef = useRef<VoiceCallState>('idle');
  stateRef.current = state;

  const cleanupMediaAndPc = useCallback(() => {
    if (ringTimerRef.current) {
      clearTimeout(ringTimerRef.current);
      ringTimerRef.current = null;
    }
    if (durationTimerRef.current) {
      clearInterval(durationTimerRef.current);
      durationTimerRef.current = null;
    }
    if (pcRef.current) {
      try {
        pcRef.current.close();
      } catch {
        // ignore
      }
      pcRef.current = null;
    }
    if (localStreamRef.current) {
      try {
        localStreamRef.current.getTracks?.().forEach((t: any) => t.stop?.());
      } catch {
        // ignore
      }
      localStreamRef.current = null;
    }
    setIsMuted(false);
  }, []);

  const resetToIdle = useCallback(() => {
    cleanupMediaAndPc();
    activeCallIdRef.current = null;
    isInitiatorRef.current = false;
    connectedAtRef.current = null;
    setDurationSec(0);
    setState('idle');
  }, [cleanupMediaAndPc]);

  const finishAndLog = useCallback(
    async (outcome: 'COMPLETED' | 'MISSED' | 'DECLINED') => {
      const elapsed =
        connectedAtRef.current !== null
          ? Math.max(1, Math.round((Date.now() - connectedAtRef.current) / 1000))
          : 0;
      const shouldLog = isInitiatorRef.current || outcome === 'DECLINED';
      resetToIdle();
      if (shouldLog && bookingId) {
        await logChatCall(bookingId, {
          durationSec: outcome === 'COMPLETED' ? elapsed : 0,
          outcome,
        }).catch(() => undefined);
        onCallLogged?.();
      }
    },
    [bookingId, onCallLogged, resetToIdle],
  );

  const createPeerConnection = useCallback(
    async (callId: string, iceServers: Array<{ urls: string | string[] }>) => {
      const rtc = resolveNativeWebRtc();
      if (!rtc) {
        throw new Error('Thiết bị chưa liên kết module âm thanh WebRTC (react-native-webrtc).');
      }
      const stream = await rtc.mediaDevices.getUserMedia({ audio: true, video: false });
      localStreamRef.current = stream;

      const pc = new rtc.RTCPeerConnection({ iceServers });
      pcRef.current = pc;

      stream.getTracks?.().forEach((track: any) => pc.addTrack(track, stream));

      pc.onicecandidate = (event: any) => {
        if (event?.candidate) {
          sendSignal({ callId, kind: 'ICE_CANDIDATE', payload: event.candidate });
        }
      };

      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'connected') {
          if (ringTimerRef.current) {
            clearTimeout(ringTimerRef.current);
            ringTimerRef.current = null;
          }
          if (!connectedAtRef.current) {
            connectedAtRef.current = Date.now();
            setDurationSec(0);
            durationTimerRef.current = setInterval(() => {
              if (connectedAtRef.current) {
                setDurationSec(Math.floor((Date.now() - connectedAtRef.current) / 1000));
              }
            }, 1000);
          }
          setState('connected');
        } else if (
          pc.connectionState === 'failed' ||
          pc.connectionState === 'disconnected' ||
          pc.connectionState === 'closed'
        ) {
          if (stateRef.current === 'connected') {
            void finishAndLog('COMPLETED');
          }
        }
      };

      return pc;
    },
    [finishAndLog, sendSignal],
  );

  const startCall = useCallback(async () => {
    if (!bookingId || stateRef.current !== 'idle') return;
    setErrorMessage(null);

    const rtc = resolveNativeWebRtc();
    if (!rtc) {
      setState('error');
      setErrorMessage('Thiết bị chưa liên kết module âm thanh WebRTC (react-native-webrtc).');
      return;
    }

    const callId = createCallId();
    activeCallIdRef.current = callId;
    isInitiatorRef.current = true;
    setState('calling');

    try {
      const cfgRes = await getCallConfig(bookingId);
      if (!cfgRes.success || !cfgRes.data) {
        throw new Error(cfgRes.error?.message || 'Không thể lấy cấu hình cuộc gọi.');
      }

      const pc = await createPeerConnection(callId, cfgRes.data.iceServers);
      const sentRing = sendSignal({ callId, kind: 'RING' });
      if (!sentRing) {
        throw new Error('Chưa kết nối được kênh gọi thời gian thực (/ws/chat).');
      }

      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      sendSignal({ callId, kind: 'OFFER', payload: offer });

      const timeoutMs = (cfgRes.data.ringTimeoutSec || 30) * 1000;
      ringTimerRef.current = setTimeout(() => {
        if (stateRef.current === 'calling') {
          sendSignal({ callId, kind: 'HANGUP' });
          void finishAndLog('MISSED');
        }
      }, timeoutMs);
    } catch (err) {
      cleanupMediaAndPc();
      activeCallIdRef.current = null;
      isInitiatorRef.current = false;
      setState('error');
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Không thể khởi tạo cuộc gọi (hãy kiểm tra quyền micro và thử lại).',
      );
    }
  }, [bookingId, cleanupMediaAndPc, createPeerConnection, finishAndLog, sendSignal]);

  const acceptCall = useCallback(async () => {
    const callId = activeCallIdRef.current;
    if (!callId || !bookingId || stateRef.current !== 'ringing') return;
    setErrorMessage(null);
    setState('connecting');

    try {
      const cfgRes = await getCallConfig(bookingId);
      const iceServers = cfgRes.success && cfgRes.data ? cfgRes.data.iceServers : [];
      if (!pcRef.current) {
        await createPeerConnection(callId, iceServers);
      }
      sendSignal({ callId, kind: 'ACCEPT' });

      if (pcRef.current?.remoteDescription) {
        const answer = await pcRef.current.createAnswer();
        await pcRef.current.setLocalDescription(answer);
        sendSignal({ callId, kind: 'ANSWER', payload: answer });
      }
      setState('connected');
      if (!connectedAtRef.current) {
        connectedAtRef.current = Date.now();
        durationTimerRef.current = setInterval(() => {
          if (connectedAtRef.current) {
            setDurationSec(Math.floor((Date.now() - connectedAtRef.current) / 1000));
          }
        }, 1000);
      }
    } catch (err) {
      cleanupMediaAndPc();
      setState('error');
      setErrorMessage(err instanceof Error ? err.message : 'Không thể nhận cuộc gọi.');
    }
  }, [bookingId, cleanupMediaAndPc, createPeerConnection, sendSignal]);

  const declineCall = useCallback(() => {
    const callId = activeCallIdRef.current;
    if (callId) {
      sendSignal({ callId, kind: 'DECLINE' });
    }
    void finishAndLog('DECLINED');
  }, [finishAndLog, sendSignal]);

  const endCall = useCallback(() => {
    const callId = activeCallIdRef.current;
    if (callId) {
      sendSignal({ callId, kind: 'HANGUP' });
    }
    const wasConnected = stateRef.current === 'connected';
    void finishAndLog(wasConnected ? 'COMPLETED' : 'MISSED');
  }, [finishAndLog, sendSignal]);

  const toggleMute = useCallback(() => {
    if (!localStreamRef.current) return;
    const nextMuted = !isMuted;
    localStreamRef.current.getAudioTracks?.().forEach((t: any) => {
      t.enabled = !nextMuted;
    });
    setIsMuted(nextMuted);
  }, [isMuted]);

  const handleSignal = useCallback(
    async (signal: CallSignalEvent) => {
      const rtc = resolveNativeWebRtc();
      if (signal.kind === 'RING') {
        if (stateRef.current !== 'idle') {
          sendSignal({ callId: signal.callId, kind: 'BUSY' });
          return;
        }
        activeCallIdRef.current = signal.callId;
        isInitiatorRef.current = false;
        setErrorMessage(null);
        setState('ringing');
        return;
      }

      if (!activeCallIdRef.current || signal.callId !== activeCallIdRef.current) {
        return;
      }

      if (signal.kind === 'OFFER' && signal.payload && rtc) {
        try {
          if (!pcRef.current && bookingId) {
            const cfgRes = await getCallConfig(bookingId);
            const iceServers = cfgRes.success && cfgRes.data ? cfgRes.data.iceServers : [];
            await createPeerConnection(signal.callId, iceServers);
          }
          await pcRef.current?.setRemoteDescription(new rtc.RTCSessionDescription(signal.payload));
          if (stateRef.current === 'connected' && pcRef.current) {
            const answer = await pcRef.current.createAnswer();
            await pcRef.current.setLocalDescription(answer);
            sendSignal({ callId: signal.callId, kind: 'ANSWER', payload: answer });
          }
        } catch {
          // ignore invalid offer
        }
      } else if (signal.kind === 'ANSWER' && signal.payload && rtc) {
        try {
          await pcRef.current?.setRemoteDescription(new rtc.RTCSessionDescription(signal.payload));
        } catch {
          // ignore
        }
      } else if (signal.kind === 'ICE_CANDIDATE' && signal.payload && rtc) {
        try {
          await pcRef.current?.addIceCandidate(new rtc.RTCIceCandidate(signal.payload));
        } catch {
          // ignore
        }
      } else if (signal.kind === 'DECLINE' || signal.kind === 'BUSY') {
        setErrorMessage(
          signal.kind === 'BUSY'
            ? 'Người nhận đang bận cuộc gọi khác.'
            : 'Người nhận đã từ chối cuộc gọi.',
        );
        void finishAndLog('DECLINED');
      } else if (signal.kind === 'HANGUP') {
        const wasConnected = stateRef.current === 'connected';
        void finishAndLog(wasConnected ? 'COMPLETED' : 'MISSED');
      }
    },
    [bookingId, createPeerConnection, finishAndLog, sendSignal],
  );

  const handleCallError = useCallback(
    (err: CallErrorEvent) => {
      cleanupMediaAndPc();
      activeCallIdRef.current = null;
      isInitiatorRef.current = false;
      setState('error');
      setErrorMessage(err.message || 'Lỗi kết nối cuộc gọi.');
    },
    [cleanupMediaAndPc],
  );

  useEffect(() => {
    return () => {
      cleanupMediaAndPc();
    };
  }, [cleanupMediaAndPc]);

  return {
    state,
    isMuted,
    durationSec,
    errorMessage,
    startCall,
    acceptCall,
    declineCall,
    endCall,
    toggleMute,
    clearError: () => {
      setErrorMessage(null);
      if (stateRef.current === 'error') setState('idle');
    },
    handleSignal,
    handleCallError,
  };
}
