import React, { useEffect, useRef, useState } from 'react';
import io, { Socket } from 'socket.io-client';
import SimplePeer, { type Instance as PeerInstance } from 'simple-peer';

// Use environment variable if available, otherwise fallback to local IP for dev
const SERVER_URL = import.meta.env.VITE_SERVER_URL || 'http://10.84.242.42:5000';
const socket: Socket = io(SERVER_URL);

function App() {
  const [roomId, setRoomId] = useState('');
  const [joined, setJoined] = useState(false);
  const [isHost, setIsHost] = useState(false);
  // Removed unused stream/peers state

  const videoRef = useRef<HTMLVideoElement>(null);
  const peerVideoRef = useRef<HTMLVideoElement>(null);
  const peersRef = useRef<{ [key: string]: PeerInstance }>({});

  useEffect(() => {
    socket.on('user-connected', (userId: string) => {
      console.log('User connected:', userId);
      if (isHost && videoRef.current) {
        // Cast to any to avoid TS error for captureStream as it's not in standard types yet for all browsers
        const videoEl = videoRef.current as any;
        const streamToSend = videoEl.captureStream ? videoEl.captureStream() : videoEl.mozCaptureStream();
        if (streamToSend) {
          connectToNewUser(userId, streamToSend);
        }
      }
    });

    socket.on('signal', (data: { signal: any, from: string }) => {
      console.log('Received signal from:', data.from);
      if (peersRef.current[data.from]) {
        peersRef.current[data.from].signal(data.signal);
      } else {
        // I am the peer joining, receiving signal from host (or existing peer)
        // But in this simple model, only Host streams. 
        // If I am a peer, I expect a signal from Host to initiate? 
        // Actually, Host initiates. Peer receives offer.

        const peer = new SimplePeer({
          initiator: false,
          trickle: false,
        });

        peer.on('signal', (signal) => {
          socket.emit('signal', { signal, to: data.from, from: socket.id });
        });

        peer.on('stream', (remoteStream) => {
          console.log('Received stream');
          if (peerVideoRef.current) {
            peerVideoRef.current.srcObject = remoteStream;
            peerVideoRef.current.play();
          }
        });

        peer.signal(data.signal);
        peersRef.current[data.from] = peer;
      }
    });

    socket.on('user-disconnected', (userId: string) => {
      if (peersRef.current[userId]) {
        peersRef.current[userId].destroy();
        const newPeers = { ...peersRef.current };
        delete newPeers[userId];
        peersRef.current = newPeers;
      }
    });

    return () => {
      socket.off('user-connected');
      socket.off('signal');
      socket.off('user-disconnected');
    };
  }, [isHost]);

  const connectToNewUser = (userId: string, stream: MediaStream) => {
    const peer = new SimplePeer({
      initiator: true,
      trickle: false,
      stream,
    });

    peer.on('signal', (signal) => {
      socket.emit('signal', { signal, to: userId, from: socket.id });
    });

    peersRef.current[userId] = peer;
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file && videoRef.current) {
      const url = URL.createObjectURL(file);
      videoRef.current.src = url;
      setIsHost(true);
    }
  };

  const joinRoom = () => {
    if (roomId) {
      socket.emit('join-room', roomId, socket.id);
      setJoined(true);
    }
  };

  const createRoom = () => {
    const newRoomId = Math.random().toString(36).substring(2, 8).toUpperCase();
    setRoomId(newRoomId);
    socket.emit('join-room', newRoomId, socket.id);
    setJoined(true);
    setIsHost(true); // Creator is usually the host initially
  };

  return (
    <div className="min-h-screen bg-gray-900 text-white p-8 flex flex-col items-center">
      <h1 className="text-4xl font-bold mb-8 text-transparent bg-clip-text bg-gradient-to-r from-purple-400 to-pink-600">
        Local Watch Party
      </h1>

      {!joined ? (
        <div className="bg-gray-800 p-6 rounded-lg shadow-lg space-y-6 w-full max-w-md">
          <div className="space-y-4">
            <h2 className="text-xl font-semibold text-gray-200">Join Existing Room</h2>
            <div>
              <label className="block text-sm font-medium mb-2 text-gray-400">Room ID</label>
              <input
                type="text"
                value={roomId}
                onChange={(e) => setRoomId(e.target.value)}
                className="w-full px-4 py-2 bg-gray-700 rounded border border-gray-600 focus:outline-none focus:border-purple-500 transition-colors"
                placeholder="Enter Room ID"
              />
            </div>
            <button
              onClick={joinRoom}
              disabled={!roomId}
              className="w-full bg-purple-600 hover:bg-purple-700 disabled:bg-gray-600 disabled:cursor-not-allowed text-white font-bold py-2 px-4 rounded transition-all transform hover:scale-[1.02]"
            >
              Join Room
            </button>
          </div>

          <div className="relative">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-gray-700"></div>
            </div>
            <div className="relative flex justify-center text-sm">
              <span className="px-2 bg-gray-800 text-gray-500">Or</span>
            </div>
          </div>

          <div className="space-y-4">
            <h2 className="text-xl font-semibold text-gray-200">Host a New Party</h2>
            <button
              onClick={createRoom}
              className="w-full bg-gradient-to-r from-pink-500 to-orange-500 hover:from-pink-600 hover:to-orange-600 text-white font-bold py-2 px-4 rounded transition-all transform hover:scale-[1.02]"
            >
              Create New Room
            </button>
          </div>
        </div>
      ) : (
        <div className="w-full max-w-6xl space-y-6">
          <div className="flex justify-between items-center bg-gray-800 p-4 rounded-lg">
            <div>
              <span className="text-gray-400">Room ID: </span>
              <span className="font-mono font-bold">{roomId}</span>
            </div>
            <div className="text-sm text-gray-400">
              {isHost ? 'You are the Host' : 'You are a Guest'}
            </div>
          </div>

          <div className="relative aspect-video bg-black rounded-xl overflow-hidden shadow-2xl border border-gray-800">
            {/* Host Player */}
            <video
              ref={videoRef}
              controls={isHost}
              className={`w-full h-full object-contain ${!isHost ? 'hidden' : ''}`}
              playsInline
            />

            {/* Peer Player */}
            <video
              ref={peerVideoRef}
              controls={false} // Peer shouldn't control playback
              className={`w-full h-full object-contain ${isHost ? 'hidden' : ''}`}
              playsInline
            />

            {!isHost && !peerVideoRef.current?.srcObject && (
              <div className="absolute inset-0 flex items-center justify-center text-gray-500">
                Waiting for host to stream...
              </div>
            )}
          </div>

          {isHost && (
            <div className="bg-gray-800 p-6 rounded-lg">
              <label className="block text-sm font-medium mb-2">Select Movie File</label>
              <input
                type="file"
                accept="video/*"
                onChange={handleFileChange}
                className="block w-full text-sm text-gray-400
                  file:mr-4 file:py-2 file:px-4
                  file:rounded-full file:border-0
                  file:text-sm file:font-semibold
                  file:bg-purple-600 file:text-white
                  hover:file:bg-purple-700
                "
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default App;
