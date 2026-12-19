import { useEffect, useMemo, useState } from "react";
import { adminApi, errorCode } from "../../lib/api";
import {
  IconBolt,
  IconCheck,
  IconClose,
  IconEdit,
  IconEye,
  IconRefresh,
  IconTrash,
} from "./AdminIcons";
import type {
  AdminAiDirectorSettings,
  AdminAiQueueItem,
  AdminAiSnapshot,
  AiDirectorMode,
  AiDirectorMood,
  AiPreviewAction,
  KickOverrideMode,
  ToastKind,
} from "./adminTypes";

interface RefChatAiDirectorPanelProps {
  ai: AdminAiSnapshot | null;
  onAiUpdate: (next: AdminAiSnapshot) => void;
  onMessagesChanged: () => void;
  onOpenVeniceConfig: () => void;
  notify: (text: string, kind?: ToastKind) => void;
}

const MOOD_PRESETS: ReadonlyArray<{
  key: AiDirectorMood;
  label: string;
  hint: string;
}> = [
  { key: "chill", label: "Off-Stream Chill", hint: "Slow lazy banter" },
  { key: "pre_stream", label: "Pre-Stream Hype", hint: "Getting ready" },
  { key: "live_slots", label: "Live Slot Action", hint: "Fast bonus talk" },
  { key: "max_win", label: "Max Win Hype", hint: "Celebration burst" },
  { key: "copium", label: "Rip / Copium", hint: "Dead bonus tilt" },
];

const SPICE_OPTIONS: ReadonlyArray<{ level: 1 | 2 | 3; label: string; desc: string }> = [
  { level: 1, label: "1 · Mild", desc: "Playful roasts, clean" },
  { level: 2, label: "2 · Kick Chat", desc: "Casual swearing & tilt" },
  { level: 3, label: "3 · Unfiltered", desc: "Full uncensored Venice" },
];

function fmtCountdown(targetMs: number, nowMs: number): string {
  const diffSec = Math.round((targetMs - nowMs) / 1000);
  if (diffSec <= 0) return "due now";
  if (diffSec < 60) return `in ${diffSec}s`;
  const min = Math.floor(diffSec / 60);
  const sec = diffSec % 60;
  return sec > 0 ? `in ${min}m ${sec}s` : `in ${min}m`;
}

function fmtTtlRemaining(expiresAt: number, nowMs: number): string {
  if (!expiresAt) return "No expiry";
  const diffMin = Math.round((expiresAt - nowMs) / 60_000);
  if (diffMin <= 0) return "Expired";
  if (diffMin < 60) return `${diffMin}m left`;
  const hr = Math.floor(diffMin / 60);
  const min = diffMin % 60;
  return min > 0 ? `${hr}h ${min}m left` : `${hr}h left`;
}

export function RefChatAiDirectorPanel({
  ai,
  onAiUpdate,
  onMessagesChanged,
  onOpenVeniceConfig,
  notify,
}: RefChatAiDirectorPanelProps) {
  const [savingSetting, setSavingSetting] = useState(false);
  const [triggerPrompt, setTriggerPrompt] = useState("");
  const [triggerBusy, setTriggerBusy] = useState<string | null>(null);
  const [topicDraft, setTopicDraft] = useState("");
  const [topicTtlMin, setTopicTtlMin] = useState<number>(120);
  const [previewWave, setPreviewWave] = useState<{
    model: string;
    actions: AiPreviewAction[];
  } | null>(null);
  const [editingQueueId, setEditingQueueId] = useState<number | null>(null);
  const [editingQueueText, setEditingQueueText] = useState("");
  const [clockNow, setClockNow] = useState(() => Date.now());

  const settings = ai?.settings ?? null;
  const runtime = ai?.runtime ?? null;
  const queue = ai?.queue ?? [];

  useEffect(() => {
    if (settings) {
      setTopicDraft(settings.topicNote || "");
    }
  }, [settings?.topicNote]);

  // Local 1s tick for countdown labels
  useEffect(() => {
    const id = window.setInterval(() => setClockNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const hasScheduled = queue.some((q) => q.status === "scheduled");

  // Poll AI status every 4s while running or delivering queued items
  useEffect(() => {
    if (!ai) return;
    if (settings?.mode === "off" && !hasScheduled) return;
    let prevScheduledCount = queue.filter((q) => q.status === "scheduled").length;
    const timer = window.setInterval(async () => {
      try {
        const res = await adminApi<{ ok?: boolean; ai?: AdminAiSnapshot }>("/api/admin/chat/ai");
        if (res.ai) {
          const nextCount = res.ai.queue.filter((q) => q.status === "scheduled").length;
          onAiUpdate(res.ai);
          if (nextCount < prevScheduledCount) {
            onMessagesChanged();
          }
          prevScheduledCount = nextCount;
        }
      } catch {
        /* quiet background poll */
      }
    }, 4000);
    return () => window.clearInterval(timer);
  }, [ai, settings?.mode, hasScheduled, onAiUpdate, onMessagesChanged, queue]);

  const patchSettings = async (patch: Partial<AdminAiDirectorSettings> & { topicTtlMinutes?: number }) => {
    setSavingSetting(true);
    try {
      const res = await adminApi<{ ok?: boolean; ai?: AdminAiSnapshot }>(
        "/api/admin/chat/ai/settings",
        { method: "PUT", body: patch },
      );
      if (res.ai) onAiUpdate(res.ai);
    } catch (err) {
      notify(`Could not update AI setting: ${errorCode(err)}`, "error");
    } finally {
      setSavingSetting(false);
    }
  };

  const handleSaveTopic = async (ttlMinutes?: number, overrideText?: string) => {
    const text = overrideText !== undefined ? overrideText : topicDraft.trim();
    const ttl = ttlMinutes !== undefined ? ttlMinutes : topicTtlMin;
    setSavingSetting(true);
    try {
      const res = await adminApi<{ ok?: boolean; ai?: AdminAiSnapshot }>(
        "/api/admin/chat/ai/settings",
        {
          method: "PUT",
          body: { topicNote: text, topicTtlMinutes: text ? ttl : 0 },
        },
      );
      if (res.ai) onAiUpdate(res.ai);
      setTopicDraft(text);
      notify(text ? "Updated live context note" : "Cleared live context note", "success");
    } catch (err) {
      notify(`Topic update failed: ${errorCode(err)}`, "error");
    } finally {
      setSavingSetting(false);
    }
  };

  const handleTrigger = async (
    kind: "scene" | "hype_raffle" | "hype_leaderboard",
    previewOnly = false,
  ) => {
    setTriggerBusy(previewOnly ? "preview" : kind);
    try {
      const res = await adminApi<{
        ok?: boolean;
        status?: string;
        model?: string;
        actions?: AiPreviewAction[];
        ai?: AdminAiSnapshot;
      }>("/api/admin/chat/ai/trigger", {
        method: "POST",
        body: {
          kind,
          prompt: triggerPrompt.trim(),
          previewOnly,
          forcePublish: !previewOnly && settings?.approvalMode !== "approval",
        },
      });
      if (res.ai) onAiUpdate(res.ai);
      if (previewOnly && Array.isArray(res.actions)) {
        setPreviewWave({ model: res.model || settings?.model || "", actions: res.actions });
        notify(`Generated ${res.actions.length} preview action(s)`, "info");
      } else {
        setPreviewWave(null);
        setTriggerPrompt("");
        notify(
          res.status === "draft"
            ? "Draft wave added to Sandbox approval queue"
            : `Wave queued (${res.actions?.length ?? 0} action(s))`,
          "success",
        );
      }
    } catch (err) {
      notify(`Trigger failed: ${errorCode(err)}`, "error");
    } finally {
      setTriggerBusy(null);
    }
  };

  const handlePublishPreview = async () => {
    if (!previewWave || previewWave.actions.length === 0) return;
    setTriggerBusy("publish_preview");
    try {
      const res = await adminApi<{ ok?: boolean; ai?: AdminAiSnapshot }>(
        "/api/admin/chat/ai/trigger",
        {
          method: "POST",
          body: {
            kind: "publish_preview",
            model: previewWave.model,
            actions: previewWave.actions,
          },
        },
      );
      if (res.ai) onAiUpdate(res.ai);
      setPreviewWave(null);
      notify("Preview wave scheduled for live delivery", "success");
    } catch (err) {
      notify(`Publish failed: ${errorCode(err)}`, "error");
    } finally {
      setTriggerBusy(null);
    }
  };

  const handlePauseAndClear = async () => {
    setTriggerBusy("clear_pause");
    try {
      const res = await adminApi<{ ok?: boolean; deleted?: number; ai?: AdminAiSnapshot }>(
        "/api/admin/chat/ai/queue/clear",
        { method: "POST", body: { pause: true } },
      );
      if (res.ai) onAiUpdate(res.ai);
      notify(`AI paused & cleared ${res.deleted ?? 0} queued item(s)`, "info");
    } catch (err) {
      notify(`Pause failed: ${errorCode(err)}`, "error");
    } finally {
      setTriggerBusy(null);
    }
  };

  const handleApproveWave = async (waveId: string) => {
    setTriggerBusy(`approve:${waveId}`);
    try {
      const res = await adminApi<{ ok?: boolean; count?: number; ai?: AdminAiSnapshot }>(
        "/api/admin/chat/ai/queue/approve",
        { method: "POST", body: { waveId } },
      );
      if (res.ai) onAiUpdate(res.ai);
      onMessagesChanged();
      notify(`Published wave (${res.count ?? 0} action(s))`, "success");
    } catch (err) {
      notify(`Approve failed: ${errorCode(err)}`, "error");
    } finally {
      setTriggerBusy(null);
    }
  };

  const handleDeleteQueue = async (id: number, wholeWave = false) => {
    try {
      const res = await adminApi<{ ok?: boolean; ai?: AdminAiSnapshot }>(
        `/api/admin/chat/ai/queue/${id}${wholeWave ? "?wave=1" : ""}`,
        { method: "DELETE" },
      );
      if (res.ai) onAiUpdate(res.ai);
    } catch (err) {
      notify(`Delete failed: ${errorCode(err)}`, "error");
    }
  };

  const handleSaveQueueEdit = async (id: number) => {
    try {
      const res = await adminApi<{ ok?: boolean; ai?: AdminAiSnapshot }>(
        `/api/admin/chat/ai/queue/${id}`,
        { method: "PATCH", body: { content: editingQueueText.trim() } },
      );
      if (res.ai) onAiUpdate(res.ai);
      setEditingQueueId(null);
      setEditingQueueText("");
    } catch (err) {
      notify(`Edit failed: ${errorCode(err)}`, "error");
    }
  };

  const draftWaves = useMemo(() => {
    const map = new Map<string, AdminAiQueueItem[]>();
    for (const item of queue) {
      if (item.status !== "draft") continue;
      const list = map.get(item.wave_id) || [];
      list.push(item);
      map.set(item.wave_id, list);
    }
    return Array.from(map.entries());
  }, [queue]);

  const scheduledItems = useMemo(
    () => queue.filter((q) => q.status === "scheduled"),
    [queue],
  );

  if (!ai || !settings || !runtime) {
    return (
      <div className="kadm-card kadm-panel">
        <p className="kadm-muted">Loading AI Director status…</p>
      </div>
    );
  }

  return (
    <div className="kadm-stack">
      {/* Missing API key notice */}
      {!settings.apiKeyConfigured && (
        <div className="kadm-card kadm-panel kadm-ai-callout">
          <div>
            <strong>Venice.ai API Key Required</strong>
            <p className="kadm-muted" style={{ margin: "4px 0 0" }}>
              Add your Venice.ai API key in Venice &amp; Gate (or set <code>VENICE_API_KEY</code> in <code>.env</code>) to activate uncensored AI chatters.
            </p>
          </div>
          <button
            type="button"
            className="kadm-btn kadm-btn--primary kadm-btn--xs"
            onClick={onOpenVeniceConfig}
          >
            Configure Key
          </button>
        </div>
      )}

      {/* Telemetry & Mode Control */}
      <div className="kadm-card kadm-panel">
        <div className="kadm-panel__head" style={{ flexWrap: "wrap", gap: 8 }}>
          <div>
            <h3 className="kadm-panel__title">AI Director</h3>
            <span className="kadm-subtext">
              Model: <code>{settings.model}</code> · {runtime.activePersonas} active chatter{runtime.activePersonas === 1 ? "" : "s"}
            </span>
          </div>
          <div className="kadm-ai-badges">
            <span className={`kadm-badge ${settings.mode === "off" ? "kadm-badge--muted" : "kadm-badge--live"}`}>
              {settings.mode === "off" ? "AI OFF" : settings.mode === "ambient" ? "AMBIENT" : "INTERACTIVE"}
            </span>
            <span
              className={`kadm-badge ${
                runtime.kick.state === "live"
                  ? "kadm-badge--live"
                  : runtime.kick.state === "offline"
                    ? "kadm-badge--muted"
                    : "kadm-badge--warn"
              }`}
            >
              KICK: {runtime.kick.state.toUpperCase()}
              {runtime.kick.source === "override" ? " (MANUAL)" : ""}
            </span>
          </div>
        </div>

        <div className="kadm-ai-metrics">
          <div className="kadm-ai-metric">
            <span>Msgs / 24h</span>
            <strong>{runtime.budget.msgsLast24h} / {settings.maxMsgsPerDay}</strong>
          </div>
          <div className="kadm-ai-metric">
            <span>Calls / 1h</span>
            <strong>{runtime.budget.callsLastHour} / {settings.maxCallsPerHour}</strong>
          </div>
          <div className="kadm-ai-metric">
            <span>Next Scene</span>
            <strong>
              {settings.mode === "off"
                ? "Paused"
                : settings.nextSceneAt > 0
                  ? fmtCountdown(settings.nextSceneAt, clockNow)
                  : "soon"}
            </strong>
          </div>
          <div className="kadm-ai-metric">
            <span>Tokens / 24h</span>
            <strong>{runtime.budget.tokensLast24h.toLocaleString("en-US")}</strong>
          </div>
        </div>

        <div className="kadm-field" style={{ marginTop: 12 }}>
          <span className="kadm-field__label">Automation Mode</span>
          <div className="kadm-seg" style={{ width: "100%" }}>
            {(
              [
                ["off", "Off"],
                ["ambient", "Ambient Scenes"],
                ["interactive", "Full Interactive"],
              ] as Array<[AiDirectorMode, string]>
            ).map(([k, lbl]) => (
              <button
                key={k}
                type="button"
                className={`kadm-seg__btn${settings.mode === k ? " is-active" : ""}`}
                disabled={savingSetting}
                onClick={() => void patchSettings({ mode: k })}
              >
                {lbl}
              </button>
            ))}
          </div>
          <span className="kadm-field__hint">
            Interactive responds to real user messages, @mentions, and replies automatically (English only).
          </span>
        </div>

        <div className="kadm-ai-row-split" style={{ marginTop: 10 }}>
          <div className="kadm-field" style={{ flex: 1 }}>
            <span className="kadm-field__label">Delivery Mode</span>
            <div className="kadm-seg">
              <button
                type="button"
                className={`kadm-seg__btn${settings.approvalMode === "auto" ? " is-active" : ""}`}
                disabled={savingSetting}
                onClick={() => void patchSettings({ approvalMode: "auto" })}
              >
                Auto-Publish
              </button>
              <button
                type="button"
                className={`kadm-seg__btn${settings.approvalMode === "approval" ? " is-active" : ""}`}
                disabled={savingSetting}
                onClick={() => void patchSettings({ approvalMode: "approval" })}
              >
                Draft Sandbox
              </button>
            </div>
          </div>

          <button
            type="button"
            className="kadm-btn kadm-btn--danger kadm-btn--xs"
            style={{ alignSelf: "flex-end", marginBottom: 2 }}
            disabled={triggerBusy !== null}
            onClick={() => void handlePauseAndClear()}
          >
            <IconClose size={13} />
            <span>Pause &amp; Clear Queue</span>
          </button>
        </div>
      </div>

      {/* Mood, Spice & Kick Scaling */}
      <div className="kadm-card kadm-panel">
        <div className="kadm-panel__head">
          <h3 className="kadm-panel__title">Mood, Pacing &amp; Uncensored Spice</h3>
        </div>

        <div className="kadm-field">
          <span className="kadm-field__label">Chat Vibe Preset</span>
          <div className="kadm-ai-chip-grid">
            {MOOD_PRESETS.map((m) => (
              <button
                key={m.key}
                type="button"
                className={`kadm-ai-preset-btn${settings.mood === m.key ? " is-active" : ""}`}
                disabled={savingSetting}
                onClick={() => void patchSettings({ mood: m.key })}
              >
                <strong>{m.label}</strong>
                <span>{m.hint}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="kadm-field" style={{ marginTop: 12 }}>
          <span className="kadm-field__label">Uncensored Spice Level</span>
          <div className="kadm-ai-spice-grid">
            {SPICE_OPTIONS.map((opt) => (
              <button
                key={opt.level}
                type="button"
                className={`kadm-ai-preset-btn${settings.spiceLevel === opt.level ? " is-active" : ""}`}
                disabled={savingSetting}
                onClick={() => void patchSettings({ spiceLevel: opt.level })}
              >
                <strong>{opt.label}</strong>
                <span>{opt.desc}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="kadm-form-grid" style={{ marginTop: 12 }}>
          <label className="kadm-switch-row kadm-field--full">
            <div>
              <strong>Auto-Scale with Kick Live Status</strong>
              <span className="kadm-field__hint">
                Faster waves while KDeenOff is live, slower chill pace while offline.
              </span>
            </div>
            <input
              type="checkbox"
              checked={settings.kickAutoScale}
              onChange={(e) => void patchSettings({ kickAutoScale: e.target.checked })}
            />
          </label>

          <div className="kadm-field kadm-field--full">
            <span className="kadm-field__label">Kick Status Override</span>
            <div className="kadm-seg">
              {(
                [
                  ["auto", "Auto Detect"],
                  ["live", "Force Live"],
                  ["offline", "Force Offline"],
                ] as Array<[KickOverrideMode, string]>
              ).map(([k, lbl]) => (
                <button
                  key={k}
                  type="button"
                  className={`kadm-seg__btn${settings.kickOverride === k ? " is-active" : ""}`}
                  disabled={savingSetting}
                  onClick={() => void patchSettings({ kickOverride: k })}
                >
                  {lbl}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Expiring Streamer Context Note */}
      <div className="kadm-card kadm-panel">
        <div className="kadm-panel__head">
          <h3 className="kadm-panel__title">Live Streamer Context Note</h3>
          {settings.topicNote && (
            <span className="kadm-badge kadm-badge--info">
              {fmtTtlRemaining(settings.topicExpiresAt, clockNow)}
            </span>
          )}
        </div>
        <textarea
          className="kadm-textarea"
          rows={2}
          maxLength={400}
          placeholder="e.g. Spinning Wanted Dead or a Wild, 4 dead bonuses in a row, $250 raffle draw in 20 min"
          value={topicDraft}
          onChange={(e) => setTopicDraft(e.target.value)}
        />
        <div className="kadm-ai-topic-bar">
          <div className="kadm-preset-row">
            {[
              [30, "30m"],
              [120, "2h"],
              [360, "6h"],
              [0, "No Expiry"],
            ].map(([mins, lbl]) => (
              <button
                key={String(mins)}
                type="button"
                className={`kadm-btn kadm-btn--xs ${topicTtlMin === Number(mins) ? "kadm-btn--primary" : "kadm-btn--secondary"}`}
                onClick={() => setTopicTtlMin(Number(mins))}
              >
                {lbl}
              </button>
            ))}
          </div>
          <div style={{ display: "flex", gap: 6 }}>
            {settings.topicNote && (
              <button
                type="button"
                className="kadm-btn kadm-btn--ghost kadm-btn--xs"
                disabled={savingSetting}
                onClick={() => void handleSaveTopic(0, "")}
              >
                Clear
              </button>
            )}
            <button
              type="button"
              className="kadm-btn kadm-btn--primary kadm-btn--xs"
              disabled={savingSetting}
              onClick={() => void handleSaveTopic()}
            >
              <IconCheck size={13} />
              <span>Save Note</span>
            </button>
          </div>
        </div>
      </div>

      {/* Instant Triggers & Preview Sandbox */}
      <div className="kadm-card kadm-panel">
        <div className="kadm-panel__head">
          <h3 className="kadm-panel__title">Instant Wave Triggers</h3>
        </div>
        <input
          type="text"
          className="kadm-input kadm-input--compact"
          maxLength={260}
          placeholder="Optional director steer (e.g. argue about Sweet Bonanza vs Gates RTP)"
          value={triggerPrompt}
          onChange={(e) => setTriggerPrompt(e.target.value)}
        />
        <div className="kadm-ai-trigger-row">
          <button
            type="button"
            className="kadm-btn kadm-btn--primary kadm-btn--xs"
            disabled={triggerBusy !== null || !settings.apiKeyConfigured}
            onClick={() => void handleTrigger("scene", false)}
          >
            <IconBolt size={13} />
            <span>{triggerBusy === "scene" ? "Generating…" : "Spawn Scene Now"}</span>
          </button>
          <button
            type="button"
            className="kadm-btn kadm-btn--secondary kadm-btn--xs"
            disabled={triggerBusy !== null || !settings.apiKeyConfigured}
            onClick={() => void handleTrigger("scene", true)}
          >
            <IconEye size={13} />
            <span>{triggerBusy === "preview" ? "Previewing…" : "Preview (No Post)"}</span>
          </button>
          <button
            type="button"
            className="kadm-btn kadm-btn--secondary kadm-btn--xs"
            disabled={triggerBusy !== null || !settings.apiKeyConfigured}
            onClick={() => void handleTrigger("hype_raffle", false)}
          >
            <span>{triggerBusy === "hype_raffle" ? "Generating…" : "Hype Raffle"}</span>
          </button>
          <button
            type="button"
            className="kadm-btn kadm-btn--secondary kadm-btn--xs"
            disabled={triggerBusy !== null || !settings.apiKeyConfigured}
            onClick={() => void handleTrigger("hype_leaderboard", false)}
          >
            <span>{triggerBusy === "hype_leaderboard" ? "Generating…" : "Hype Leaderboard"}</span>
          </button>
        </div>

        {previewWave && (
          <div className="kadm-ai-preview-box">
            <div className="kadm-ai-preview-head">
              <strong>Preview Wave ({previewWave.model})</strong>
              <div style={{ display: "flex", gap: 6 }}>
                <button
                  type="button"
                  className="kadm-btn kadm-btn--secondary kadm-btn--xs"
                  disabled={triggerBusy !== null}
                  onClick={() => void handleTrigger("scene", true)}
                >
                  <IconRefresh size={12} />
                  <span>Regenerate</span>
                </button>
                <button
                  type="button"
                  className="kadm-btn kadm-btn--primary kadm-btn--xs"
                  disabled={triggerBusy !== null}
                  onClick={() => void handlePublishPreview()}
                >
                  <IconCheck size={12} />
                  <span>Publish Wave</span>
                </button>
                <button
                  type="button"
                  className="kadm-btn kadm-btn--ghost kadm-btn--xs"
                  onClick={() => setPreviewWave(null)}
                >
                  Discard
                </button>
              </div>
            </div>
            <div className="kadm-ai-queue-list">
              {previewWave.actions.map((a) => (
                <div key={a.idx} className="kadm-ai-queue-item">
                  <div className="kadm-ai-queue-meta">
                    <strong style={a.author_color ? { color: a.author_color } : undefined}>
                      {a.author_name}
                    </strong>
                    {a.author_badge && <span className="kadm-badge kadm-badge--warn">{a.author_badge}</span>}
                    <span className="kadm-subtext">+{a.delay_sec}s</span>
                    {a.reply_to_queue_idx !== null && (
                      <span className="kadm-badge kadm-badge--muted">reply #{a.reply_to_queue_idx + 1}</span>
                    )}
                  </div>
                  <div className="kadm-ai-queue-body">
                    {a.action_kind === "reaction"
                      ? `Reaction: ${a.reaction_key}`
                      : a.content || (a.media_alt ? `[${a.media_alt}]` : "[media]")}
                    {a.media_url && a.content && (
                      <span className="kadm-badge kadm-badge--muted" style={{ marginLeft: 6 }}>
                        +{a.media_alt || "emote"}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Draft Sandbox Approval Queue & Scheduled Outbox */}
      {(draftWaves.length > 0 || scheduledItems.length > 0) && (
        <div className="kadm-card kadm-panel">
          <div className="kadm-panel__head">
            <h3 className="kadm-panel__title">
              Outbox Queue ({draftWaves.length} draft · {scheduledItems.length} scheduled)
            </h3>
          </div>

          {draftWaves.map(([waveId, items]) => (
            <div key={waveId} className="kadm-ai-draft-wave">
              <div className="kadm-ai-preview-head">
                <span className="kadm-badge kadm-badge--warn">DRAFT WAVE · {items.length}</span>
                <div style={{ display: "flex", gap: 6 }}>
                  <button
                    type="button"
                    className="kadm-btn kadm-btn--primary kadm-btn--xs"
                    disabled={triggerBusy !== null}
                    onClick={() => void handleApproveWave(waveId)}
                  >
                    <IconCheck size={12} />
                    <span>Publish Wave</span>
                  </button>
                  <button
                    type="button"
                    className="kadm-btn kadm-btn--ghost kadm-btn--xs"
                    onClick={() => void handleDeleteQueue(items[0].id, true)}
                  >
                    Discard
                  </button>
                </div>
              </div>
              <div className="kadm-ai-queue-list">
                {items.map((item) => (
                  <div key={item.id} className="kadm-ai-queue-item">
                    <div className="kadm-ai-queue-meta">
                      <strong style={item.author_color ? { color: item.author_color } : undefined}>
                        {item.author_name}
                      </strong>
                      {item.action_kind === "reaction" && (
                        <span className="kadm-badge kadm-badge--muted">REACT</span>
                      )}
                      <div style={{ marginLeft: "auto", display: "flex", gap: 4 }}>
                        {item.action_kind === "message" && (
                          <button
                            type="button"
                            className="kadm-icon-btn"
                            title="Edit text"
                            onClick={() => {
                              setEditingQueueId(item.id);
                              setEditingQueueText(item.content);
                            }}
                          >
                            <IconEdit size={12} />
                          </button>
                        )}
                        <button
                          type="button"
                          className="kadm-icon-btn"
                          title="Remove item"
                          onClick={() => void handleDeleteQueue(item.id, false)}
                        >
                          <IconTrash size={12} />
                        </button>
                      </div>
                    </div>
                    {editingQueueId === item.id ? (
                      <form
                        style={{ display: "flex", gap: 6, marginTop: 4 }}
                        onSubmit={(e) => {
                          e.preventDefault();
                          void handleSaveQueueEdit(item.id);
                        }}
                      >
                        <input
                          type="text"
                          className="kadm-input kadm-input--compact"
                          maxLength={320}
                          value={editingQueueText}
                          onChange={(e) => setEditingQueueText(e.target.value)}
                        />
                        <button type="submit" className="kadm-btn kadm-btn--primary kadm-btn--xs">
                          Save
                        </button>
                      </form>
                    ) : (
                      <div className="kadm-ai-queue-body">
                        {item.action_kind === "reaction"
                          ? `Reaction ${item.reaction_key}`
                          : item.content || `[${item.media_alt || "emote"}]`}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          ))}

          {scheduledItems.length > 0 && (
            <div className="kadm-ai-queue-list" style={{ marginTop: draftWaves.length ? 10 : 0 }}>
              {scheduledItems.map((item) => (
                <div key={item.id} className="kadm-ai-queue-item is-scheduled">
                  <div className="kadm-ai-queue-meta">
                    <span className="kadm-badge kadm-badge--info">
                      {fmtCountdown(item.deliver_at, clockNow)}
                    </span>
                    <strong style={item.author_color ? { color: item.author_color } : undefined}>
                      {item.author_name}
                    </strong>
                    {item.action_kind === "reaction" && (
                      <span className="kadm-badge kadm-badge--muted">REACT</span>
                    )}
                    <div style={{ marginLeft: "auto", display: "flex", gap: 4 }}>
                      {item.action_kind === "message" && (
                        <button
                          type="button"
                          className="kadm-icon-btn"
                          title="Edit text"
                          onClick={() => {
                            setEditingQueueId(item.id);
                            setEditingQueueText(item.content);
                          }}
                        >
                          <IconEdit size={12} />
                        </button>
                      )}
                      <button
                        type="button"
                        className="kadm-icon-btn"
                        title="Cancel"
                        onClick={() => void handleDeleteQueue(item.id, false)}
                      >
                        <IconTrash size={12} />
                      </button>
                    </div>
                  </div>
                  {editingQueueId === item.id ? (
                    <form
                      style={{ display: "flex", gap: 6, marginTop: 4 }}
                      onSubmit={(e) => {
                        e.preventDefault();
                        void handleSaveQueueEdit(item.id);
                      }}
                    >
                      <input
                        type="text"
                        className="kadm-input kadm-input--compact"
                        maxLength={320}
                        value={editingQueueText}
                        onChange={(e) => setEditingQueueText(e.target.value)}
                      />
                      <button type="submit" className="kadm-btn kadm-btn--primary kadm-btn--xs">
                        Save
                      </button>
                    </form>
                  ) : (
                    <div className="kadm-ai-queue-body">
                      {item.action_kind === "reaction"
                        ? `Reaction ${item.reaction_key}`
                        : item.content || `[${item.media_alt || "emote"}]`}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
