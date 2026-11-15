export type BrainTopic =
  | 'MATCH_INTRO'
  | 'KICKOFF'
  | 'GOAL'
  | 'SAVE'
  | 'WOODWORK'
  | 'SKILL_BEAT'
  | 'TACKLE'
  | 'FOUL'
  | 'OFFSIDE'
  | 'HYPER_STRIKE'
  | 'REPLAY_START'
  | 'HALFTIME_BREAK'
  | 'FULLTIME';

export interface BrainEvent {
  id: number;
  time: string;
  topic: BrainTopic;
  headline: string;
  detail: string;
  clubIndex?: number | null;
}

type Subscriber = (event: BrainEvent) => void;

/**
 * Central Pub/Sub Event Bus (synthesized from AIM OS App Brain architecture)
 * Coordinates gameplay announcements, commentary feed, and optional live voice narration.
 */
export class AIMBrainBus {
  private subscribers: Map<BrainTopic | '*', Subscriber[]> = new Map();
  private history: BrainEvent[] = [];
  private nextId = 1;
  private voiceEnabled = false;
  private lastSpokenAt = 0;

  public setVoiceEnabled(enabled: boolean) {
    this.voiceEnabled = enabled;
    if (!enabled && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  }

  public isVoiceEnabled(): boolean {
    return this.voiceEnabled;
  }

  public subscribe(topic: BrainTopic | '*', cb: Subscriber): () => void {
    const list = this.subscribers.get(topic) || [];
    list.push(cb);
    this.subscribers.set(topic, list);
    return () => {
      const cur = this.subscribers.get(topic) || [];
      this.subscribers.set(
        topic,
        cur.filter((fn) => fn !== cb)
      );
    };
  }

  public publish(
    topic: BrainTopic,
    headline: string,
    detail: string,
    clubIndex: number | null = null,
    speak = false
  ): BrainEvent {
    const now = new Date();
    const time = now.toTimeString().slice(0, 8);
    const ev: BrainEvent = {
      id: this.nextId++,
      time,
      topic,
      headline,
      detail,
      clubIndex,
    };

    this.history.unshift(ev);
    if (this.history.length > 25) this.history.pop();

    (this.subscribers.get(topic) || []).forEach((cb) => cb(ev));
    (this.subscribers.get('*') || []).forEach((cb) => cb(ev));

    if (speak && this.voiceEnabled) {
      this.speakLine(detail);
    }
    return ev;
  }

  public getFeed(limit = 4): string[] {
    return this.history.slice(0, limit).map((e) => `${e.headline}: ${e.detail}`);
  }

  public clear() {
    this.history = [];
  }

  private speakLine(text: string) {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const now = performance.now();
    if (now - this.lastSpokenAt < 2200) return;
    this.lastSpokenAt = now;
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.rate = 1.08;
      utter.pitch = 1.0;
      utter.volume = 0.85;
      window.speechSynthesis.speak(utter);
    } catch {
      // Speech synthesis optional
    }
  }
}
