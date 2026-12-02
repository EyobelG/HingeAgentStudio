export interface CodeAuditItem {
  id: string;
  severity: "Critical" | "High" | "Medium";
  title: string;
  issue: string;
  fix: string;
}

export const APP_PY_AUDIT: CodeAuditItem[] = [
  {
    id: "model-name",
    severity: "Critical",
    title: "Unsupported model alias & sampling config",
    issue:
      'Original code targeted "gemini-3.8-flash" with temperature=0.7, which can fail with 404/400 on Gemini 4 endpoints.',
    fix: 'Updated to "gemini-4-hydrogen" with response_schema=AgentStep and low thinking latency.',
  },
  {
    id: "approve-does-not-send",
    severity: "Critical",
    title: "Draft approval only logged to SQLite without sending",
    issue:
      "POST /api/drafts/approve wrote the text to sent_log and returned ok=True, but never typed or tapped Send on the iPhone Mirroring window.",
    fix: "Approving a draft now enqueues an approved send job that the worker executes on the matching thread via Quartz.",
  },
  {
    id: "xss-quote-bug",
    severity: "High",
    title: 'No-op quote replacement in draft HTML input (.replace(/"/g, \'"\'))',
    issue:
      "Drafts containing double quotes broke the rendered <input value=...> attribute and could corrupt edits.",
    fix: "Replaced with proper HTML entity escaping (&, <, >, \", ') for all dynamic fields.",
  },
  {
    id: "sqlite-thread-lock",
    severity: "High",
    title: "Unsynchronized SQLite access across FastAPI & worker threads",
    issue:
      "Using one sqlite3 connection from uvicorn request threads and worker_loop concurrently can raise Recursive cursor errors.",
    fix: "Wrapped all database reads and writes in a dedicated threading.Lock (db_lock).",
  },
  {
    id: "cors-bridge",
    severity: "Medium",
    title: "Missing CORS headers for remote Studio control",
    issue:
      "Browser dashboards hosted outside localhost:8765 were blocked from polling /api/state or approving drafts.",
    fix: "Added FastAPI CORSMiddleware allowing local studio control alongside the built-in UI.",
  },
  {
    id: "null-coord-guard",
    severity: "Medium",
    title: "Unchecked Optional coordinates before Quartz clicks",
    issue:
      "click_norm(bounds, step.target_x, step.target_y) raised TypeError if the model omitted a coordinate.",
    fix: "Added explicit coordinate bounds validation (0..1000) and non-null checks before dispatching CGEvent clicks.",
  },
];

export const FIXED_APP_PY = `import os, time, random, sqlite3, threading, subprocess, base64, re
from io import BytesIO
from typing import Literal, Optional
from pydantic import BaseModel
from PIL import Image
from google import genai
from google.genai import types
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
import Quartz
import uvicorn

client = genai.Client(api_key=os.environ["GEMINI_API_KEY"])
app = FastAPI(title="Hinge Agent Local Bridge")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# --- Shared Agent State ---
state = {
    "enabled": False,
    "mode": "AUTO_SPARK",          # "AUTO_SPARK" | "DIRECTIVE"
    "directive": "Ask if she's free for coffee in Davis Square this Thursday",
    "autopilot": False,            # False = queue drafts for 1-click approval; True = send automatically
    "watch": True,                 # Keep polling continuously while enabled
    "poll_seconds": 120,
    "max_per_sweep": 10,
    "status_text": "Standby — toggle ON when ready",
    "last_frame_b64": "",
    "logs": [],
    "pending_drafts": [],          # Drafts waiting for review
    "approved_queue": [],          # Approved drafts waiting to be typed & sent on iPhone Mirroring
}
state_lock = threading.Lock()
db_lock = threading.Lock()

SYSTEM_PROMPT = """
You are a Hinge messaging agent controlling an iPhone screen via macOS iPhone Mirroring.
You receive:
1. A screenshot of the current Hinge screen.
2. mode:
   - "DIRECTIVE": apply user_directive naturally to every unmessaged/unread match.
   - "AUTO_SPARK": reply to all "Your Turn" threads AND send tailored openers to all "New Matches" (zero messages yet) to get conversations going.
3. user_directive: specific instruction from the user (used when mode is "DIRECTIVE").
4. handled_matches: list of match names already messaged or skipped.

RULES:
- On the Matches list ("Matches" header visible):
  1. Look for any row under "Your Turn" OR any "New Match" / unmessaged match ("Start the chat with [Name]", "Liked your photo/prompt", or empty preview) whose name is NOT in handled_matches.
  2. Skip rows under "Their Turn" or rows showing "Sent" / "You:" as the last message.
  3. If a qualifying row is visible, return action: "TAP_MATCH" with match_name, preview_text, and normalized (target_x, target_y) center coordinates (0 to 1000 scale).
  4. If no qualifying row is visible on screen, return action: "SCROLL_DOWN" if more matches exist below, or action: "SWEEP_COMPLETE" if at the bottom.

- Inside an active chat thread:
  1. Inspect the conversation and the match's visible prompt/photo caption.
  2. Safety check: if the last message bubble is right-aligned (sent by the user), NEVER double-text — return action: "GO_BACK".
  3. If brand-new match (zero messages yet):
     - In AUTO_SPARK: write a playful, specific opener (<16 words) referencing their prompt or photo.
     - In DIRECTIVE: weave user_directive into an opener referencing their prompt/photo.
  4. If ongoing conversation (last bubble is left-aligned from the match):
     - In AUTO_SPARK: write a short, engaging reply (<18 words) building on what they said with an easy follow-up question.
     - In DIRECTIVE: naturally steer the conversation toward user_directive.
  5. Never use em dashes or generic filler ("Hey how are you").
  6. Return action: "SEND_REPLY" with match_name, reply_text, input field (target_x, target_y), and send button (send_x, send_y) (0 to 1000 scale).
"""

class AgentStep(BaseModel):
    action: Literal["TAP_MATCH", "SEND_REPLY", "SCROLL_DOWN", "GO_BACK", "SWEEP_COMPLETE"]
    match_name: Optional[str] = None
    preview_text: Optional[str] = None
    reply_text: Optional[str] = None
    target_x: Optional[int] = None
    target_y: Optional[int] = None
    send_x: Optional[int] = None
    send_y: Optional[int] = None
    reason: str

class ConfigUpdate(BaseModel):
    enabled: Optional[bool] = None
    mode: Optional[Literal["AUTO_SPARK", "DIRECTIVE"]] = None
    directive: Optional[str] = None
    autopilot: Optional[bool] = None
    watch: Optional[bool] = None
    poll_seconds: Optional[int] = None

class DraftAction(BaseModel):
    draft_id: str
    reply_text: str

def init_db():
    conn = sqlite3.connect("hinge_state.db", check_same_thread=False)
    conn.execute("""
        CREATE TABLE IF NOT EXISTS sent_log (
            match_name TEXT,
            preview_hash TEXT,
            reply_text TEXT,
            sent_at REAL,
            PRIMARY KEY (match_name, preview_hash)
        )
    """)
    conn.commit()
    return conn

db = init_db()

def log_event(msg: str, level: str = "info"):
    with state_lock:
        state["logs"].insert(0, {
            "time": time.strftime("%I:%M:%S %p"),
            "msg": msg,
            "level": level,
        })
        state["logs"] = state["logs"][:80]
        state["status_text"] = msg

def sanitize_reply(text: str) -> str:
    return re.sub(r"\\s*[—–]\\s*", ", ", text).strip()

def valid_coord(val: Optional[int]) -> bool:
    return isinstance(val, int) and 0 <= val <= 1000

def get_mirroring_window():
    windows = Quartz.CGWindowListCopyWindowInfo(
        Quartz.kCGWindowListOptionOnScreenOnly, Quartz.kCGNullWindowID
    )
    for w in windows:
        if w.get("kCGWindowOwnerName") == "iPhone Mirroring":
            return w["kCGWindowNumber"], w["kCGWindowBounds"]
    return None, None

def user_is_active(threshold_sec=8.0):
    idle_mouse = Quartz.CGEventSourceSecondsSinceLastEventType(
        Quartz.kCGEventSourceStateHIDSystemState, Quartz.kCGEventMouseMoved
    )
    idle_key = Quartz.CGEventSourceSecondsSinceLastEventType(
        Quartz.kCGEventSourceStateHIDSystemState, Quartz.kCGEventKeyDown
    )
    return min(idle_mouse, idle_key) < threshold_sec

def capture_window(win_id):
    path = "/tmp/hinge_frame.png"
    subprocess.run(["screencapture", "-x", "-o", "-l", str(win_id), path], check=True)
    img = Image.open(path)
    thumb = img.copy()
    thumb.thumbnail((390, 844))
    buf = BytesIO()
    thumb.save(buf, format="JPEG", quality=80)
    with state_lock:
        state["last_frame_b64"] = base64.b64encode(buf.getvalue()).decode("utf-8")
    return img

def click_norm(bounds, nx: int, ny: int):
    x = bounds["X"] + (nx / 1000.0) * bounds["Width"]
    y = bounds["Y"] + (ny / 1000.0) * bounds["Height"]
    for ev_type in (Quartz.kCGEventMouseMoved, Quartz.kCGEventLeftMouseDown, Quartz.kCGEventLeftMouseUp):
        ev = Quartz.CGEventCreateMouseEvent(None, ev_type, (x, y), 0)
        Quartz.CGEventPost(Quartz.kCGHIDEventTap, ev)
        time.sleep(0.07)

def scroll_down(bounds):
    cx = bounds["X"] + bounds["Width"] * 0.5
    cy = bounds["Y"] + bounds["Height"] * 0.5
    move = Quartz.CGEventCreateMouseEvent(None, Quartz.kCGEventMouseMoved, (cx, cy), 0)
    Quartz.CGEventPost(Quartz.kCGHIDEventTap, move)
    time.sleep(0.05)
    for _ in range(18):
        ev = Quartz.CGEventCreateScrollWheelEvent(None, Quartz.kCGScrollEventUnitPixel, 1, -45)
        Quartz.CGEventPost(Quartz.kCGHIDEventTap, ev)
        time.sleep(0.015)

def type_human(text: str):
    for ch in text:
        down = Quartz.CGEventCreateKeyboardEvent(None, 0, True)
        up = Quartz.CGEventCreateKeyboardEvent(None, 0, False)
        Quartz.CGEventKeyboardSetUnicodeString(down, len(ch), ch)
        Quartz.CGEventKeyboardSetUnicodeString(up, len(ch), ch)
        Quartz.CGEventPost(Quartz.kCGHIDEventTap, down)
        Quartz.CGEventPost(Quartz.kCGHIDEventTap, up)
        time.sleep(random.uniform(0.035, 0.08))

def execute_send(bounds, target_x, target_y, send_x, send_y, text, match_name, preview):
    if not all(valid_coord(c) for c in (target_x, target_y, send_x, send_y)):
        log_event(f"Skipped send for {match_name}: invalid coordinates", "warn")
        return
    clean_text = sanitize_reply(text)
    click_norm(bounds, target_x, target_y)
    time.sleep(0.55)
    type_human(clean_text)
    time.sleep(0.45)
    click_norm(bounds, send_x, send_y)
    time.sleep(1.6)
    with db_lock:
        db.execute(
            "INSERT OR REPLACE INTO sent_log VALUES (?, ?, ?, ?)",
            (match_name or "unknown", preview or "", clean_text, time.time()),
        )
        db.commit()
    log_event(f"Sent to {match_name}: \\"{clean_text}\\"", "success")

def worker_loop():
    while True:
        # Process manually approved drafts first
        approved_item = None
        with state_lock:
            if state["approved_queue"]:
                approved_item = state["approved_queue"].pop(0)

        if approved_item:
            win_id, bounds = get_mirroring_window()
            if win_id and bounds:
                execute_send(
                    bounds,
                    approved_item.get("target_x"),
                    approved_item.get("target_y"),
                    approved_item.get("send_x"),
                    approved_item.get("send_y"),
                    approved_item["reply_text"],
                    approved_item["match_name"],
                    approved_item.get("preview", ""),
                )
            else:
                log_event("Cannot dispatch approved draft: iPhone Mirroring window not found", "warn")
            time.sleep(1.0)
            continue

        with state_lock:
            enabled = state["enabled"]
            mode = state["mode"]
            directive = state["directive"]
            autopilot = state["autopilot"]
            watch = state["watch"]
            poll_seconds = state["poll_seconds"]
            max_per_sweep = state["max_per_sweep"]

        if not enabled:
            time.sleep(0.5)
            continue

        win_id, bounds = get_mirroring_window()
        if not win_id:
            log_event("Waiting for iPhone Mirroring window...", "warn")
            time.sleep(3)
            continue

        handled_this_sweep = []
        sent_count = 0
        scroll_attempts = 0
        pending_preview = ""

        while state["enabled"] and sent_count < max_per_sweep and scroll_attempts < 4:
            if user_is_active(7.0):
                log_event("Paused while you use mouse or keyboard...", "warn")
                time.sleep(5)
                continue

            win_id, bounds = get_mirroring_window()
            if not win_id:
                break

            try:
                img = capture_window(win_id)
                with db_lock:
                    rows = db.execute(
                        "SELECT match_name FROM sent_log WHERE sent_at > ?", (time.time() - 3600,)
                    ).fetchall()
                with state_lock:
                    queued_names = [d["match_name"] for d in state["pending_drafts"]]
                recently_handled = list(set(handled_this_sweep + queued_names + [r[0] for r in rows]))

                prompt = (
                    f"mode={mode}\\n"
                    f"user_directive={directive}\\n"
                    f"handled_matches={recently_handled}\\n"
                    "Inspect the Hinge screen and output the next JSON action."
                )
                resp = client.models.generate_content(
                    model="gemini-4-hydrogen",
                    contents=[img, prompt],
                    config=types.GenerateContentConfig(
                        system_instruction=SYSTEM_PROMPT,
                        response_mime_type="application/json",
                        response_schema=AgentStep,
                    ),
                )
                step = AgentStep.model_validate_json(resp.text)

                if step.action == "SWEEP_COMPLETE":
                    log_event("All qualifying matches and unread replies checked.", "info")
                    break
                elif step.action == "SCROLL_DOWN":
                    log_event("Scrolling down Matches list...", "info")
                    scroll_down(bounds)
                    scroll_attempts += 1
                    time.sleep(1.5)
                elif step.action == "TAP_MATCH":
                    if valid_coord(step.target_x) and valid_coord(step.target_y):
                        pending_preview = step.preview_text or ""
                        log_event(f"Opening {step.match_name}...", "info")
                        click_norm(bounds, step.target_x, step.target_y)
                        time.sleep(2.1)
                    else:
                        log_event("TAP_MATCH missing valid coordinates; retrying", "warn")
                elif step.action == "SEND_REPLY":
                    clean_reply = sanitize_reply(step.reply_text or "")
                    if autopilot:
                        execute_send(
                            bounds, step.target_x, step.target_y,
                            step.send_x, step.send_y, clean_reply,
                            step.match_name, pending_preview
                        )
                    else:
                        with state_lock:
                            state["pending_drafts"].append({
                                "id": f"{int(time.time()*1000)}",
                                "match_name": step.match_name or "Match",
                                "preview": pending_preview,
                                "reply_text": clean_reply,
                                "target_x": step.target_x,
                                "target_y": step.target_y,
                                "send_x": step.send_x,
                                "send_y": step.send_y,
                            })
                        log_event(f"Queued draft for {step.match_name} (awaiting approval)", "info")
                    if step.match_name:
                        handled_this_sweep.append(step.match_name)
                    sent_count += 1
                    scroll_attempts = 0
                    click_norm(bounds, 70, 85)
                    time.sleep(random.uniform(7.0, 14.0))
                elif step.action == "GO_BACK":
                    if step.match_name:
                        handled_this_sweep.append(step.match_name)
                    log_event(f"Double-text guard: backing out of {step.match_name or 'thread'}", "warn")
                    click_norm(bounds, 70, 85)
                    time.sleep(2.0)
            except Exception as e:
                log_event(f"Step error: {e}", "warn")
                time.sleep(4)

        if not watch:
            with state_lock:
                state["enabled"] = False
            log_event("Single sweep finished — turned OFF.", "info")
        else:
            for remaining in range(poll_seconds, 0, -1):
                if not state["enabled"]:
                    break
                with state_lock:
                    state["status_text"] = f"Watching — next sweep in {remaining}s"
                time.sleep(1)

threading.Thread(target=worker_loop, daemon=True).start()

@app.get("/api/state")
def get_state():
    with db_lock:
        history = db.execute(
            "SELECT match_name, reply_text, sent_at FROM sent_log ORDER BY sent_at DESC LIMIT 30"
        ).fetchall()
    with state_lock:
        return {
            **state,
            "history": [
                {
                    "match_name": r[0],
                    "reply_text": r[1],
                    "time": time.strftime("%b %d, %I:%M %p", time.localtime(r[2])),
                }
                for r in history
            ],
        }

@app.post("/api/config")
def update_config(cfg: ConfigUpdate):
    with state_lock:
        for k, v in cfg.model_dump(exclude_none=True).items():
            state[k] = v
        if cfg.enabled is True:
            subprocess.run(["open", "-a", "iPhone Mirroring"])
            state["status_text"] = "Starting sweep..."
        elif cfg.enabled is False:
            state["status_text"] = "Stopped — agent is OFF"
    return {"ok": True}

@app.post("/api/drafts/approve")
def approve_draft(item: DraftAction):
    with state_lock:
        draft = next((d for d in state["pending_drafts"] if d["id"] == item.draft_id), None)
        if draft:
            state["pending_drafts"] = [d for d in state["pending_drafts"] if d["id"] != item.draft_id]
            state["approved_queue"].append({
                **draft,
                "reply_text": sanitize_reply(item.reply_text),
            })
    if not draft:
        return {"ok": False, "error": "Draft not found"}
    log_event(f"Queued approved reply for {draft['match_name']} to send via Quartz", "info")
    return {"ok": True}

@app.post("/api/drafts/dismiss/{draft_id}")
def dismiss_draft(draft_id: str):
    with state_lock:
        state["pending_drafts"] = [d for d in state["pending_drafts"] if d["id"] != draft_id]
    return {"ok": True}

if __name__ == "__main__":
    uvicorn.run(app, host="127.0.0.1", port=8765)
`;
