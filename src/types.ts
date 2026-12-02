export type AgentMode = "AUTO_SPARK" | "DIRECTIVE";

export type AgentAction =
  | "TAP_MATCH"
  | "SEND_REPLY"
  | "SCROLL_DOWN"
  | "GO_BACK"
  | "SWEEP_COMPLETE";

export interface AgentStep {
  action: AgentAction;
  match_name?: string;
  preview_text?: string;
  reply_text?: string;
  target_x?: number;
  target_y?: number;
  send_x?: number;
  send_y?: number;
  reason: string;
}

export interface ChatMessage {
  id: string;
  sender: "match" | "user";
  text: string;
  timestamp: string;
}

export interface MatchThread {
  id: string;
  name: string;
  age: number;
  avatar: string;
  section: "YOUR_TURN" | "NEW_MATCH" | "THEIR_TURN";
  promptQuestion: string;
  promptAnswer: string;
  likedItemLabel: string;
  previewText: string;
  timeAgo: string;
  messages: ChatMessage[];
}

export interface DraftItem {
  id: string;
  matchId?: string;
  match_name: string;
  preview: string;
  reply_text: string;
  mode: AgentMode;
  target_x?: number;
  target_y?: number;
  send_x?: number;
  send_y?: number;
  reason: string;
  createdAt: string;
}

export interface SentLogItem {
  id: string;
  match_name: string;
  reply_text: string;
  mode: AgentMode;
  source: "Autopilot" | "Approved Draft" | "Local Bridge";
  time: string;
}

export interface ActivityLog {
  id: string;
  time: string;
  msg: string;
  action?: AgentAction;
  level: "info" | "success" | "warn" | "error";
}

export type AppTab = "control" | "inspector" | "history" | "bridge";

export type RuntimeTarget = "simulator" | "local_bridge";

export interface LocalBridgeState {
  enabled: boolean;
  mode: AgentMode;
  directive: string;
  autopilot: boolean;
  watch: boolean;
  poll_seconds: number;
  status_text: string;
  last_frame_b64: string;
  logs: Array<{ time: string; msg: string; level: string }>;
  pending_drafts: Array<{
    id: string;
    match_name: string;
    preview: string;
    reply_text: string;
    target_x?: number;
    target_y?: number;
    send_x?: number;
    send_y?: number;
  }>;
  history: Array<{
    match_name: string;
    reply_text: string;
    time: string;
  }>;
}
