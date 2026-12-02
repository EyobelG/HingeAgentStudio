import { MatchThread } from "../types";

const WIDTH = 390;
const HEIGHT = 844;

const imageCache = new Map<string, HTMLImageElement>();

function loadImage(src: string): Promise<HTMLImageElement | null> {
  if (imageCache.has(src)) {
    return Promise.resolve(imageCache.get(src)!);
  }
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      imageCache.set(src, img);
      resolve(img);
    };
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.split(" ");
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && current) {
      lines.push(current);
      current = word;
    } else {
      current = test;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function drawCircularImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | null,
  cx: number,
  cy: number,
  radius: number,
  fallbackLetter: string
) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.closePath();
  ctx.clip();
  if (img) {
    const size = radius * 2;
    ctx.drawImage(img, cx - radius, cy - radius, size, size);
  } else {
    ctx.fillStyle = "#2E2635";
    ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);
    ctx.fillStyle = "#E2E8F0";
    ctx.font = "600 18px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(fallbackLetter, cx, cy);
  }
  ctx.restore();
}

function drawStatusBar(ctx: CanvasRenderingContext2D) {
  ctx.fillStyle = "#111111";
  ctx.font = "600 14px -apple-system, BlinkMacSystemFont, sans-serif";
  ctx.textAlign = "left";
  ctx.fillText("10:26", 28, 34);

  // Dynamic Island
  ctx.fillStyle = "#0A0A0A";
  drawRoundedRect(ctx, 138, 12, 114, 30, 15);
  ctx.fill();

  // Battery & Signal indicators
  ctx.fillStyle = "#111111";
  ctx.fillRect(326, 26, 3, 8);
  ctx.fillRect(331, 24, 3, 10);
  ctx.fillRect(336, 21, 3, 13);
  ctx.strokeStyle = "#111111";
  ctx.lineWidth = 1.4;
  drawRoundedRect(ctx, 346, 22, 22, 11, 3);
  ctx.stroke();
  ctx.fillRect(348, 24, 15, 7);
}

export interface RenderedRowHitbox {
  matchId: string;
  matchName: string;
  centerXNorm: number;
  centerYNorm: number;
  topY: number;
  bottomY: number;
}

export async function renderHingeScreenToDataUrl(params: {
  matches: MatchThread[];
  activeMatchId: string | null;
  scrollOffset: number;
  draftTypingText?: string;
}): Promise<{ dataUrl: string; hitboxes: RenderedRowHitbox[] }> {
  const { matches, activeMatchId, scrollOffset, draftTypingText } = params;
  const canvas = document.createElement("canvas");
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const ctx = canvas.getContext("2d")!;

  // White Hinge iOS light surface for crisp OCR/vision contrast
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  drawStatusBar(ctx);

  const hitboxes: RenderedRowHitbox[] = [];

  if (!activeMatchId) {
    // --- MATCHES LIST VIEW ---
    ctx.fillStyle = "#111111";
    ctx.font = "700 28px Georgia, serif";
    ctx.textAlign = "left";
    ctx.fillText("Matches", 22, 92);

    ctx.strokeStyle = "#ECECEC";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, 108);
    ctx.lineTo(WIDTH, 108);
    ctx.stroke();

    const yourTurn = matches.filter((m) => m.section === "YOUR_TURN");
    const newMatches = matches.filter((m) => m.section === "NEW_MATCH");
    const theirTurn = matches.filter((m) => m.section === "THEIR_TURN");

    const sections: Array<{ title: string; badge?: string; items: MatchThread[] }> = [];
    if (yourTurn.length > 0) sections.push({ title: `Your Turn (${yourTurn.length})`, items: yourTurn });
    if (newMatches.length > 0) sections.push({ title: `New Matches (${newMatches.length})`, items: newMatches });
    if (theirTurn.length > 0) sections.push({ title: `Their Turn (${theirTurn.length})`, items: theirTurn });

    // Preload avatars
    const loadedAvatars = new Map<string, HTMLImageElement | null>();
    await Promise.all(
      matches.map(async (m) => {
        loadedAvatars.set(m.id, await loadImage(m.avatar));
      })
    );

    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 109, WIDTH, HEIGHT - 185);
    ctx.clip();

    let y = 134 - scrollOffset;

    for (const sec of sections) {
      ctx.fillStyle = "#6B7280";
      ctx.font = "600 13px -apple-system, sans-serif";
      ctx.textAlign = "left";
      ctx.fillText(sec.title, 22, y);
      y += 18;

      for (const match of sec.items) {
        const rowTop = y;
        const rowHeight = 82;
        const rowCenterY = rowTop + rowHeight / 2;

        // Subtle separator
        ctx.strokeStyle = "#F3F4F6";
        ctx.beginPath();
        ctx.moveTo(86, rowTop + rowHeight);
        ctx.lineTo(WIDTH - 16, rowTop + rowHeight);
        ctx.stroke();

        // Avatar
        drawCircularImage(ctx, loadedAvatars.get(match.id) ?? null, 48, rowCenterY, 26, match.name[0]);

        // Name
        ctx.fillStyle = "#111827";
        ctx.font = "600 16px -apple-system, sans-serif";
        ctx.textAlign = "left";
        ctx.fillText(match.name, 88, rowTop + 31);

        // Turn tag for Your Turn / New Match clarity
        if (match.section === "YOUR_TURN") {
          ctx.fillStyle = "#5B2C6F";
          drawRoundedRect(ctx, WIDTH - 94, rowTop + 16, 74, 20, 10);
          ctx.fill();
          ctx.fillStyle = "#FFFFFF";
          ctx.font = "600 11px -apple-system, sans-serif";
          ctx.textAlign = "center";
          ctx.fillText("Your Turn", WIDTH - 57, rowTop + 30);
        } else if (match.section === "NEW_MATCH") {
          ctx.fillStyle = "#111827";
          drawRoundedRect(ctx, WIDTH - 98, rowTop + 16, 78, 20, 10);
          ctx.fill();
          ctx.fillStyle = "#FFFFFF";
          ctx.font = "600 11px -apple-system, sans-serif";
          ctx.textAlign = "center";
          ctx.fillText("New Match", WIDTH - 59, rowTop + 30);
        } else {
          ctx.fillStyle = "#9CA3AF";
          ctx.font = "500 11px -apple-system, sans-serif";
          ctx.textAlign = "right";
          ctx.fillText("Sent", WIDTH - 20, rowTop + 30);
        }

        // Preview line
        ctx.fillStyle = match.section === "THEIR_TURN" ? "#9CA3AF" : "#4B5563";
        ctx.font = "400 13px -apple-system, sans-serif";
        ctx.textAlign = "left";
        const truncated =
          match.previewText.length > 42
            ? `${match.previewText.slice(0, 41)}…`
            : match.previewText;
        ctx.fillText(truncated, 88, rowTop + 54);

        if (rowCenterY > 120 && rowCenterY < HEIGHT - 84) {
          hitboxes.push({
            matchId: match.id,
            matchName: match.name,
            centerXNorm: Math.round((WIDTH * 0.5) / WIDTH * 1000),
            centerYNorm: Math.round((rowCenterY / HEIGHT) * 1000),
            topY: rowTop,
            bottomY: rowTop + rowHeight,
          });
        }

        y += rowHeight;
      }

      y += 22;
    }

    ctx.restore();

    // Bottom Hinge tab bar
    ctx.fillStyle = "#111111";
    ctx.fillRect(0, HEIGHT - 76, WIDTH, 76);
    ctx.fillStyle = "#9CA3AF";
    ctx.font = "600 12px -apple-system, sans-serif";
    ctx.textAlign = "center";
    const tabs = ["Discover", "Standouts", "Likes You", "Matches", "Profile"];
    tabs.forEach((label, idx) => {
      const tx = (WIDTH / 5) * idx + WIDTH / 10;
      ctx.fillStyle = label === "Matches" ? "#FFFFFF" : "#6B7280";
      ctx.fillText(label, tx, HEIGHT - 34);
    });
  } else {
    // --- ACTIVE CHAT THREAD VIEW ---
    const match = matches.find((m) => m.id === activeMatchId);
    if (match) {
      const avatarImg = await loadImage(match.avatar);

      // Header bar
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(0, 52, WIDTH, 60);
      ctx.strokeStyle = "#ECECEC";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, 112);
      ctx.lineTo(WIDTH, 112);
      ctx.stroke();

      // Back arrow at (70, 85) normalized => x ~ 27, y ~ 72
      ctx.strokeStyle = "#111111";
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(32, 72);
      ctx.lineTo(22, 82);
      ctx.lineTo(32, 92);
      ctx.stroke();

      drawCircularImage(ctx, avatarImg, 62, 82, 18, match.name[0]);

      ctx.fillStyle = "#111111";
      ctx.font = "600 17px -apple-system, sans-serif";
      ctx.textAlign = "left";
      ctx.fillText(`${match.name}`, 90, 87);

      // Prompt & Photo Context Card
      let y = 132;
      ctx.fillStyle = "#F9F8F6";
      ctx.strokeStyle = "#E5E7EB";
      ctx.lineWidth = 1;
      drawRoundedRect(ctx, 20, y, WIDTH - 40, 152, 14);
      ctx.fill();
      ctx.stroke();

      // Small photo thumbnail inside prompt card
      if (avatarImg) {
        ctx.save();
        drawRoundedRect(ctx, 34, y + 16, 64, 64, 10);
        ctx.clip();
        ctx.drawImage(avatarImg, 34, y + 16, 64, 64);
        ctx.restore();
      }

      ctx.fillStyle = "#6B7280";
      ctx.font = "600 11px -apple-system, sans-serif";
      ctx.textAlign = "left";
      ctx.fillText(match.likedItemLabel.toUpperCase(), 112, y + 32);

      ctx.fillStyle = "#374151";
      ctx.font = "600 13px -apple-system, sans-serif";
      ctx.fillText(match.promptQuestion, 112, y + 52);

      ctx.fillStyle = "#111827";
      ctx.font = "500 14px Georgia, serif";
      const promptLines = wrapText(ctx, `"${match.promptAnswer}"`, WIDTH - 84);
      let py = y + 102;
      for (const line of promptLines.slice(0, 3)) {
        ctx.fillText(line, 34, py);
        py += 18;
      }

      y += 178;

      if (match.messages.length === 0) {
        ctx.fillStyle = "#6B7280";
        ctx.font = "500 13px -apple-system, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(`You matched with ${match.name}`, WIDTH / 2, y + 20);
        ctx.fillStyle = "#9CA3AF";
        ctx.font = "400 12px -apple-system, sans-serif";
        ctx.fillText("Start the conversation based on their prompt or photo", WIDTH / 2, y + 42);
      } else {
        for (const msg of match.messages) {
          const isUser = msg.sender === "user";
          ctx.font = "400 14px -apple-system, sans-serif";
          const lines = wrapText(ctx, msg.text, 232);
          const bubbleW = Math.min(
            262,
            Math.max(...lines.map((l) => ctx.measureText(l).width)) + 30
          );
          const bubbleH = lines.length * 20 + 22;
          const bx = isUser ? WIDTH - 20 - bubbleW : 20;

          ctx.fillStyle = isUser ? "#5B2C6F" : "#F3F4F6";
          drawRoundedRect(ctx, bx, y, bubbleW, bubbleH, 16);
          ctx.fill();

          ctx.fillStyle = isUser ? "#FFFFFF" : "#111827";
          ctx.textAlign = "left";
          let ly = y + 24;
          for (const line of lines) {
            ctx.fillText(line, bx + 15, ly);
            ly += 20;
          }

          ctx.fillStyle = "#9CA3AF";
          ctx.font = "400 10px -apple-system, sans-serif";
          ctx.textAlign = isUser ? "right" : "left";
          ctx.fillText(
            isUser ? `You · ${msg.timestamp}` : `${match.name} · ${msg.timestamp}`,
            isUser ? WIDTH - 22 : 24,
            y + bubbleH + 14
          );

          y += bubbleH + 30;
        }
      }

      // Bottom message input bar
      const barY = HEIGHT - 92;
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(0, barY - 12, WIDTH, 104);
      ctx.strokeStyle = "#ECECEC";
      ctx.beginPath();
      ctx.moveTo(0, barY - 12);
      ctx.lineTo(WIDTH, barY - 12);
      ctx.stroke();

      // Input pill
      ctx.fillStyle = "#F9FAFB";
      ctx.strokeStyle = "#D1D5DB";
      ctx.lineWidth = 1.2;
      drawRoundedRect(ctx, 18, barY, 286, 44, 22);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = draftTypingText ? "#111827" : "#9CA3AF";
      ctx.font = "400 14px -apple-system, sans-serif";
      ctx.textAlign = "left";
      const inputDisplay = draftTypingText
        ? draftTypingText.length > 34
          ? `${draftTypingText.slice(0, 33)}…`
          : draftTypingText
        : "Send a message";
      ctx.fillText(inputDisplay, 34, barY + 27);

      // Send button
      ctx.fillStyle = "#5B2C6F";
      drawRoundedRect(ctx, 314, barY + 2, 58, 40, 20);
      ctx.fill();
      ctx.fillStyle = "#FFFFFF";
      ctx.font = "600 13px -apple-system, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("Send", 343, barY + 27);
    }
  }

  return {
    dataUrl: canvas.toDataURL("image/jpeg", 0.88),
    hitboxes,
  };
}
