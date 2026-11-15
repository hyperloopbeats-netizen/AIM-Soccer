import express, { Request, Response } from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { createServer as createViteServer } from 'vite';
import { WebSocket, WebSocketServer } from 'ws';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json({ limit: '1mb' }));

// --- SERVER-SIDE GEMINI API CLIENT ---
function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ ok: true, service: 'aim-kick-soccer', wsPath: '/ws' });
});

// --- GEMINI PRE-MATCH NARRATOR ENDPOINTS ---
interface PreMatchRequestBody {
  homeName: string;
  awayName: string;
  stadiumName: string;
  campaignMode: string;
  storyTitle?: string;
  weather: string;
  homeFormation: string;
  awayFormation: string;
  homeTopPlayer?: string;
  homeTopMake?: string;
  awayTopPlayer?: string;
  awayTopMake?: string;
  homeWorldRank?: number;
  awayWorldRank?: number;
}

app.post('/api/narrator/prematch', async (req: Request, res: Response) => {
  const ai = getGeminiClient();
  const body = (req.body || {}) as PreMatchRequestBody;
  if (!ai) {
    res.status(503).json({
      error: 'Gemini narrator unavailable: GEMINI_API_KEY is not configured in environment.',
    });
    return;
  }

  const homeName = String(body.homeName || 'Home XI');
  const awayName = String(body.awayName || 'Away XI');
  const stadiumName = String(body.stadiumName || 'Vancouver Waterfront Stadium');
  const campaignMode = String(body.campaignMode || 'SKIRMISH');
  const weather = String(body.weather || 'SUNLIT_DAY');
  const homeFormation = String(body.homeFormation || '4-3-3');
  const awayFormation = String(body.awayFormation || '4-2-3-1');
  const homeTopPlayer = String(body.homeTopPlayer || 'the #9 Striker');
  const homeTopMake = String(body.homeTopMake || 'Clinical Finisher');
  const awayTopPlayer = String(body.awayTopPlayer || 'the Playmaker');
  const awayTopMake = String(body.awayTopMake || 'Creative #10');
  const storyTitle = body.storyTitle ? `Chapter context: ${body.storyTitle}.` : '';

  const prompt = [
    `You are the lead international football TV broadcast narrator for AIM Sports HD in Vancouver.`,
    `Generate an electrifying pre-match studio opener for ${homeName} (${homeFormation}, rank #${body.homeWorldRank ?? 12}) vs ${awayName} (${awayFormation}, rank #${body.awayWorldRank ?? 18}) at ${stadiumName}.`,
    `Mode: ${campaignMode}. Conditions: ${weather}. ${storyTitle}`,
    `Spotlight Makes: Home star ${homeTopPlayer} (${homeTopMake}) against Away danger man ${awayTopPlayer} (${awayTopMake}).`,
    `Keep headline crisp (max 8 words), leadCommentary 2 punchy broadcast sentences, tacticalKey 1 crisp sentence referencing both formations, starWatch 1 sentence naming both players and their Make archetypes, and speechScript 35-48 natural spoken words ready to voice live over roaring stadium crowd ambience.`,
  ].join(' ');

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            headline: { type: Type.STRING },
            leadCommentary: { type: Type.STRING },
            tacticalKey: { type: Type.STRING },
            starWatch: { type: Type.STRING },
            speechScript: { type: Type.STRING },
          },
          required: [
            'headline',
            'leadCommentary',
            'tacticalKey',
            'starWatch',
            'speechScript',
          ],
        },
      },
    });

    const rawText = response.text;
    if (!rawText) {
      res.status(502).json({ error: 'Gemini returned empty narration response.' });
      return;
    }

    const parsed = JSON.parse(rawText);
    res.json(parsed);
  } catch (err) {
    console.error('Gemini prematch error:', err);
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Failed to generate pre-match narration.',
    });
  }
});

app.post('/api/narrator/tts', async (req: Request, res: Response) => {
  const ai = getGeminiClient();
  const script = String(req.body?.text || '').trim();
  if (!script) {
    res.status(400).json({ error: 'Missing narration text.' });
    return;
  }
  if (!ai) {
    res.status(503).json({
      error: 'Gemini TTS unavailable: GEMINI_API_KEY is not configured in environment.',
    });
    return;
  }

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-3.8-flash-lite-tts',
      contents: [
        {
          parts: [
            {
              text: `Read with dramatic, authoritative live stadium television broadcast energy: ${script}`,
            },
          ],
        },
      ],
      config: {
        responseModalities: ['AUDIO'],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName: 'Fenrir' },
          },
        },
      },
    });

    const part = response.candidates?.[0]?.content?.parts?.[0];
    const audioBase64 = part?.inlineData?.data;
    const mimeType = part?.inlineData?.mimeType || 'audio/wav';
    if (!audioBase64) {
      res.status(502).json({ error: 'Gemini TTS did not return audio data.' });
      return;
    }
    res.json({ audioBase64, mimeType });
  } catch (err) {
    console.error('Gemini TTS error:', err);
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Failed to synthesize pre-match voice.',
    });
  }
});

// --- REAL-TIME AUTHORITATIVE WEBSOCKET MULTIPLAYER ROOMS ---
interface RoomPeer {
  ws: WebSocket;
  role: 'HOST' | 'GUEST';
  clubId: string;
  ready: boolean;
}

interface MatchRoom {
  code: string;
  host: RoomPeer;
  guest: RoomPeer | null;
  started: boolean;
  halfDurationSeconds: number;
  weather: string;
  createdAt: number;
}

const rooms = new Map<string, MatchRoom>();

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  for (let attempt = 0; attempt < 16; attempt++) {
    let code = '';
    for (let i = 0; i < 6; i++) {
      code += chars[Math.floor(Math.random() * chars.length)];
    }
    if (!rooms.has(code)) return code;
  }
  return `AK${Date.now().toString().slice(-4)}`;
}

function sendJson(ws: WebSocket | null | undefined, payload: unknown) {
  if (!ws || ws.readyState !== WebSocket.OPEN) return;
  ws.send(JSON.stringify(payload));
}

function broadcastRoomState(room: MatchRoom) {
  const base = {
    type: 'room:update',
    roomCode: room.code,
    started: room.started,
    halfDurationSeconds: room.halfDurationSeconds,
    weather: room.weather,
    hostClub: room.host.clubId,
    hostReady: room.host.ready,
    guestConnected: Boolean(room.guest),
    guestClub: room.guest?.clubId ?? 'CRIMSON',
    guestReady: room.guest?.ready ?? false,
  };
  sendJson(room.host.ws, { ...base, yourRole: 'HOST' });
  if (room.guest) {
    sendJson(room.guest.ws, { ...base, yourRole: 'GUEST' });
  }
}

app.get('/api/rooms', (_req: Request, res: Response) => {
  const openRooms = Array.from(rooms.values())
    .filter((r) => !r.guest && !r.started)
    .slice(0, 12)
    .map((r) => ({
      code: r.code,
      hostClub: r.host.clubId,
      halfDurationSeconds: r.halfDurationSeconds,
      createdAt: r.createdAt,
    }));
  res.json({ rooms: openRooms });
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';
  const httpServer = http.createServer(app);
  const wss = new WebSocketServer({ server: httpServer, path: '/ws' });

  wss.on('connection', (ws: WebSocket) => {
    let joinedRoomCode: string | null = null;
    let peerRole: 'HOST' | 'GUEST' | null = null;

    ws.on('message', (rawData) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(rawData));
      } catch {
        return;
      }

      const type = String(msg.type || '');

      if (type === 'ping') {
        sendJson(ws, { type: 'pong', ts: msg.ts });
        return;
      }

      if (type === 'room:create') {
        // Leave prior room if any
        if (joinedRoomCode && rooms.has(joinedRoomCode)) {
          const old = rooms.get(joinedRoomCode)!;
          if (peerRole === 'HOST') {
            if (old.guest) sendJson(old.guest.ws, { type: 'room:closed', reason: 'Host closed room.' });
            rooms.delete(joinedRoomCode);
          } else {
            old.guest = null;
            broadcastRoomState(old);
          }
        }

        const code = generateRoomCode();
        const room: MatchRoom = {
          code,
          host: {
            ws,
            role: 'HOST',
            clubId: String(msg.clubId || 'AZURE'),
            ready: false,
          },
          guest: null,
          started: false,
          halfDurationSeconds: Number(msg.halfDurationSeconds || 300),
          weather: String(msg.weather || 'NIGHT_FLOODLIT'),
          createdAt: Date.now(),
        };
        rooms.set(code, room);
        joinedRoomCode = code;
        peerRole = 'HOST';
        broadcastRoomState(room);
        return;
      }

      if (type === 'room:join') {
        const code = String(msg.roomCode || '')
          .trim()
          .toUpperCase();
        const room = rooms.get(code);
        if (!room) {
          sendJson(ws, { type: 'room:error', message: `Match room ${code} not found.` });
          return;
        }
        if (room.guest && room.guest.ws !== ws) {
          sendJson(ws, { type: 'room:error', message: `Match room ${code} already has 2 managers.` });
          return;
        }
        room.guest = {
          ws,
          role: 'GUEST',
          clubId: String(msg.clubId || 'BRAZIL'),
          ready: false,
        };
        joinedRoomCode = code;
        peerRole = 'GUEST';
        broadcastRoomState(room);
        return;
      }

      if (type === 'room:leave') {
        if (joinedRoomCode && rooms.has(joinedRoomCode)) {
          const room = rooms.get(joinedRoomCode)!;
          if (peerRole === 'HOST') {
            if (room.guest) sendJson(room.guest.ws, { type: 'room:closed', reason: 'Host left the lobby.' });
            rooms.delete(joinedRoomCode);
          } else {
            room.guest = null;
            room.started = false;
            broadcastRoomState(room);
          }
        }
        joinedRoomCode = null;
        peerRole = null;
        return;
      }

      if (!joinedRoomCode || !rooms.has(joinedRoomCode)) return;
      const room = rooms.get(joinedRoomCode)!;

      if (type === 'room:select_club') {
        const clubId = String(msg.clubId || 'AZURE');
        if (peerRole === 'HOST') room.host.clubId = clubId;
        else if (room.guest) room.guest.clubId = clubId;
        broadcastRoomState(room);
        return;
      }

      if (type === 'room:ready') {
        const ready = Boolean(msg.ready);
        if (peerRole === 'HOST') room.host.ready = ready;
        else if (room.guest) room.guest.ready = ready;
        broadcastRoomState(room);
        return;
      }

      if (type === 'room:settings' && peerRole === 'HOST') {
        if (msg.halfDurationSeconds) room.halfDurationSeconds = Number(msg.halfDurationSeconds);
        if (msg.weather) room.weather = String(msg.weather);
        broadcastRoomState(room);
        return;
      }

      if (type === 'room:start' && peerRole === 'HOST' && room.guest) {
        room.started = true;
        const startPayload = {
          type: 'match:begin',
          roomCode: room.code,
          homeClub: room.host.clubId,
          awayClub: room.guest.clubId,
          halfDurationSeconds: room.halfDurationSeconds,
          weather: room.weather,
        };
        sendJson(room.host.ws, startPayload);
        sendJson(room.guest.ws, startPayload);
        return;
      }

      // Guest -> Host live dual-thumbstick controller actions
      if (type === 'player:input' && peerRole === 'GUEST') {
        sendJson(room.host.ws, msg);
        return;
      }

      // Host -> Guest authoritative 3D simulation state & match lifecycle events
      if ((type === 'match:state' || type === 'match:event') && peerRole === 'HOST' && room.guest) {
        sendJson(room.guest.ws, msg);
      }
    });

    ws.on('close', () => {
      if (!joinedRoomCode || !rooms.has(joinedRoomCode)) return;
      const room = rooms.get(joinedRoomCode)!;
      if (peerRole === 'HOST') {
        if (room.guest) {
          sendJson(room.guest.ws, { type: 'room:closed', reason: 'Host disconnected.' });
        }
        rooms.delete(joinedRoomCode);
      } else if (peerRole === 'GUEST') {
        room.guest = null;
        room.started = false;
        broadcastRoomState(room);
      }
    });
  });

  if (!isProd) {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.join(__dirname, 'dist')));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(__dirname, 'dist', 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`AIM Kick server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
