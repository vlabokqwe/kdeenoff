import { useMemo, useState } from "react";
import { adminApi, errorCode } from "../../lib/api";
import { safeAvatar } from "../../lib/format";
import { IconCheck, IconDice, IconEdit, IconRefresh, IconTrash } from "./AdminIcons";
import type {
  AdminAiSnapshot,
  AdminChatPersona,
  AiArchetypeTemplate,
  PersonaShift,
  ToastKind,
} from "./adminTypes";

interface RefChatPersonasPanelProps {
  personas: AdminChatPersona[];
  archetypes: AiArchetypeTemplate[];
  apiKeyConfigured: boolean;
  onReload: () => Promise<void>;
  onAiUpdate: (next: AdminAiSnapshot) => void;
  onPickForComposer: (p: AdminChatPersona) => void;
  notify: (text: string, kind?: ToastKind) => void;
}

type PersonaFilter = "all" | "on" | "off" | "staff";

interface PersonaDraft {
  name: string;
  badge: string;
  color: string;
  avatar_url: string;
  archetype: string;
  bio_prompt: string;
  spice_level: number;
  activity_weight: string;
  lowercasePct: string;
  capsPct: string;
  emojiPct: string;
  emojiPool: string;
  tics: string;
  favSlots: string;
  allowEmotes: boolean;
  shift: PersonaShift;
  ai_enabled: boolean;
}

function toDraft(p: AdminChatPersona): PersonaDraft {
  const s = p.style;
  return {
    name: p.name,
    badge: p.badge || "",
    color: p.color || "#38BDF8",
    avatar_url: p.raw_avatar_url || "",
    archetype: p.archetype || "regular",
    bio_prompt: p.bio_prompt || "",
    spice_level: p.spice_level || 2,
    activity_weight: String(p.activity_weight ?? 1),
    lowercasePct: String(Math.round((s?.lowercaseRate ?? 0.85) * 100)),
    capsPct: String(Math.round((s?.capsRate ?? 0.15) * 100)),
    emojiPct: String(Math.round((s?.emojiRate ?? 0.12) * 100)),
    emojiPool: (s?.emojiPool || []).join(", "),
    tics: (s?.tics || []).join(", "),
    favSlots: (s?.favSlots || []).join(", "),
    allowEmotes: s?.allowEmotes !== false,
    shift: s?.shift || "any",
    ai_enabled: Boolean(p.ai_enabled),
  };
}

export function RefChatPersonasPanel({
  personas,
  archetypes,
  apiKeyConfigured,
  onReload,
  onAiUpdate,
  onPickForComposer,
  notify,
}: RefChatPersonasPanelProps) {
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<PersonaFilter>("all");
  const [editingId, setEditingId] = useState<number | null>(null);
  const [draft, setDraft] = useState<PersonaDraft | null>(null);
  const [saving, setSaving] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [genHint, setGenHint] = useState("");

  const archMap = useMemo(
    () => new Map(archetypes.map((a) => [a.key, a])),
    [archetypes],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return personas.filter((p) => {
      if (filter === "on" && !p.ai_enabled) return false;
      if (filter === "off" && p.ai_enabled) return false;
      if (filter === "staff" && !p.badge) return false;
      if (q) {
        const hay = `${p.name} ${p.badge} ${p.archetype || ""} ${p.bio_prompt || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [personas, search, filter]);

  const handleQuickToggle = async (p: AdminChatPersona) => {
    try {
      await adminApi(`/api/admin/chat/personas/${p.id}`, {
        method: "PATCH",
        body: { ai_enabled: !p.ai_enabled },
      });
      await onReload();
    } catch (err) {
      notify(`Toggle failed: ${errorCode(err)}`, "error");
    }
  };

  const handleBulk = async (action: "enable_regulars" | "disable_all") => {
    setBusyAction(action);
    try {
      const res = await adminApi<{ updated?: number }>("/api/admin/chat/personas/bulk", {
        method: "POST",
        body: { action },
      });
      await onReload();
      notify(
        action === "enable_regulars"
          ? `Enabled ${res.updated ?? 0} regulars (streamer protected)`
          : `Muted ${res.updated ?? 0} personas`,
        "info",
      );
    } catch (err) {
      notify(`Bulk update failed: ${errorCode(err)}`, "error");
    } finally {
      setBusyAction(null);
    }
  };

  const handleSyncSeeded = async () => {
    setBusyAction("sync");
    try {
      const res = await adminApi<{ inserted?: number; updated?: number; ai?: AdminAiSnapshot }>(
        "/api/admin/chat/ai/sync-personas",
        { method: "POST", body: {} },
      );
      if (res.ai) onAiUpdate(res.ai);
      await onReload();
      notify(
        `Synced seeded profiles (+${res.inserted ?? 0} new, ${res.updated ?? 0} updated)`,
        "success",
      );
    } catch (err) {
      notify(`Sync failed: ${errorCode(err)}`, "error");
    } finally {
      setBusyAction(null);
    }
  };

  const handleGeneratePersona = async () => {
    setBusyAction("generate");
    try {
      const res = await adminApi<{ persona?: AdminChatPersona; ai?: AdminAiSnapshot }>(
        "/api/admin/chat/ai/generate-persona",
        { method: "POST", body: { hint: genHint.trim() } },
      );
      if (res.ai) onAiUpdate(res.ai);
      setGenHint("");
      await onReload();
      if (res.persona) {
        notify(`Created AI chatter "${res.persona.name}"`, "success");
      }
    } catch (err) {
      notify(`Generate failed: ${errorCode(err)}`, "error");
    } finally {
      setBusyAction(null);
    }
  };

  const applyArchetypeTemplate = (archKey: string) => {
    if (!draft) return;
    const tpl = archMap.get(archKey);
    if (!tpl) {
      setDraft({ ...draft, archetype: archKey });
      return;
    }
    setDraft({
      ...draft,
      archetype: tpl.key,
      bio_prompt: tpl.defaultBio,
      spice_level: tpl.defaultSpice,
      activity_weight: String(tpl.defaultWeight),
      lowercasePct: String(Math.round(tpl.defaultStyle.lowercaseRate * 100)),
      capsPct: String(Math.round(tpl.defaultStyle.capsRate * 100)),
      emojiPct: String(Math.round(tpl.defaultStyle.emojiRate * 100)),
      emojiPool: tpl.defaultStyle.emojiPool.join(", "),
      tics: tpl.defaultStyle.tics.join(", "),
      favSlots: tpl.defaultStyle.favSlots.join(", "),
      allowEmotes: tpl.defaultStyle.allowEmotes,
      shift: tpl.defaultStyle.shift,
    });
  };

  const handleSaveEdit = async (id: number) => {
    if (!draft || !draft.name.trim()) {
      notify("Persona name is required", "error");
      return;
    }
    setSaving(true);
    try {
      await adminApi(`/api/admin/chat/personas/${id}`, {
        method: "PATCH",
        body: {
          name: draft.name.trim(),
          badge: draft.badge.trim().toUpperCase(),
          color: draft.color.trim(),
          avatar_url: draft.avatar_url.trim(),
          ai_enabled: draft.ai_enabled,
          archetype: draft.archetype,
          bio_prompt: draft.bio_prompt.trim(),
          spice_level: draft.spice_level,
          activity_weight: Math.max(0, Math.min(10, Number(draft.activity_weight) || 0)),
          style: {
            lowercaseRate: Math.max(0, Math.min(1, (Number(draft.lowercasePct) || 0) / 100)),
            capsRate: Math.max(0, Math.min(1, (Number(draft.capsPct) || 0) / 100)),
            emojiRate: Math.max(0, Math.min(1, (Number(draft.emojiPct) || 0) / 100)),
            emojiPool: draft.emojiPool.split(",").map((s) => s.trim()).filter(Boolean),
            tics: draft.tics.split(",").map((s) => s.trim()).filter(Boolean),
            favSlots: draft.favSlots.split(",").map((s) => s.trim()).filter(Boolean),
            allowEmotes: draft.allowEmotes,
            shift: draft.shift,
          },
        },
      });
      setEditingId(null);
      setDraft(null);
      await onReload();
      notify(`Updated persona "${draft.name.trim()}"`, "success");
    } catch (err) {
      notify(`Save failed: ${errorCode(err)}`, "error");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (p: AdminChatPersona) => {
    try {
      await adminApi(`/api/admin/chat/personas/${p.id}`, { method: "DELETE" });
      if (editingId === p.id) {
        setEditingId(null);
        setDraft(null);
      }
      await onReload();
      notify(`Removed persona "${p.name}"`, "info");
    } catch (err) {
      notify(`Delete failed: ${errorCode(err)}`, "error");
    }
  };

  const aiOnCount = personas.filter((p) => p.ai_enabled).length;

  return (
    <div className="kadm-stack">
      <div className="kadm-card kadm-panel">
        <div className="kadm-panel__head" style={{ flexWrap: "wrap", gap: 8 }}>
          <div>
            <h3 className="kadm-panel__title">AI Personas ({aiOnCount}/{personas.length} active)</h3>
            <span className="kadm-subtext">
              Streamer account <code>kdeenoff</code> stays protected (AI off) unless manually toggled.
            </span>
          </div>
          <button
            type="button"
            className="kadm-btn kadm-btn--secondary kadm-btn--xs"
            disabled={busyAction !== null}
            onClick={() => void handleSyncSeeded()}
          >
            <IconRefresh size={12} />
            <span>{busyAction === "sync" ? "Syncing…" : "Sync Seeded Profiles"}</span>
          </button>
        </div>

        <div className="kadm-ai-persona-toolbar">
          <button
            type="button"
            className="kadm-btn kadm-btn--secondary kadm-btn--xs"
            disabled={busyAction !== null}
            onClick={() => void handleBulk("enable_regulars")}
          >
            Enable All Regulars
          </button>
          <button
            type="button"
            className="kadm-btn kadm-btn--ghost kadm-btn--xs"
            disabled={busyAction !== null}
            onClick={() => void handleBulk("disable_all")}
          >
            Mute All
          </button>
        </div>

        <div className="kadm-ai-gen-row">
          <input
            type="text"
            className="kadm-input kadm-input--compact"
            maxLength={200}
            placeholder="Optional hint for new AI chatter (e.g. salty Aussie plinko degen)"
            value={genHint}
            onChange={(e) => setGenHint(e.target.value)}
          />
          <button
            type="button"
            className="kadm-btn kadm-btn--primary kadm-btn--xs"
            disabled={busyAction !== null || !apiKeyConfigured}
            onClick={() => void handleGeneratePersona()}
          >
            <IconDice size={13} />
            <span>{busyAction === "generate" ? "Creating…" : "AI Generate Chatter"}</span>
          </button>
        </div>
      </div>

      <div className="kadm-card kadm-panel">
        <div className="kadm-ai-filter-bar">
          <input
            type="text"
            className="kadm-input kadm-input--compact"
            placeholder="Search personas, archetypes, bio…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <div className="kadm-seg kadm-seg--compact">
            {(
              [
                ["all", "All"],
                ["on", "AI On"],
                ["off", "AI Off"],
                ["staff", "VIP/MOD"],
              ] as const
            ).map(([k, lbl]) => (
              <button
                key={k}
                type="button"
                className={`kadm-seg__btn${filter === k ? " is-active" : ""}`}
                onClick={() => setFilter(k)}
              >
                {lbl}
              </button>
            ))}
          </div>
        </div>

        <div className="kadm-ai-personas-list">
          {filtered.length === 0 ? (
            <p className="kadm-muted">No personas match your filter.</p>
          ) : (
            filtered.map((p) => {
              const avatar = safeAvatar(p.avatar_url);
              const isOpen = editingId === p.id && draft !== null;
              return (
                <div
                  key={p.id}
                  className={`kadm-ai-persona-card${p.ai_enabled ? " is-active" : ""}`}
                >
                  <div className="kadm-ai-persona-head">
                    <label className="kadm-ai-toggle" title="Include in AI automation">
                      <input
                        type="checkbox"
                        checked={Boolean(p.ai_enabled)}
                        onChange={() => void handleQuickToggle(p)}
                      />
                    </label>
                    {avatar && (
                      <img
                        src={avatar}
                        alt=""
                        width={22}
                        height={22}
                        style={{ borderRadius: "50%", objectFit: "cover", flex: "none" }}
                      />
                    )}
                    <strong style={p.color ? { color: p.color } : undefined}>{p.name}</strong>
                    {p.badge && <span className="kadm-badge kadm-badge--warn">{p.badge}</span>}
                    <span className="kadm-badge kadm-badge--muted">
                      {p.archetype || "regular"}
                    </span>
                    <span className="kadm-subtext">
                      S{p.spice_level || 2} · w{Number(p.activity_weight ?? 1).toFixed(1)}
                    </span>
                    <div style={{ marginLeft: "auto", display: "flex", gap: 4 }}>
                      <button
                        type="button"
                        className="kadm-btn kadm-btn--ghost kadm-btn--xs"
                        onClick={() => onPickForComposer(p)}
                      >
                        Use
                      </button>
                      <button
                        type="button"
                        className="kadm-btn kadm-btn--ghost kadm-btn--xs"
                        onClick={() => {
                          if (isOpen) {
                            setEditingId(null);
                            setDraft(null);
                          } else {
                            setEditingId(p.id);
                            setDraft(toDraft(p));
                          }
                        }}
                      >
                        <IconEdit size={12} />
                        <span>{isOpen ? "Close" : "Edit"}</span>
                      </button>
                    </div>
                  </div>
                  {!isOpen && p.bio_prompt && (
                    <p className="kadm-ai-persona-bio">{p.bio_prompt}</p>
                  )}

                  {isOpen && draft && (
                    <div className="kadm-ai-persona-editor">
                      <div className="kadm-form-grid">
                        <label className="kadm-field">
                          <span className="kadm-field__label">Nickname</span>
                          <input
                            type="text"
                            className="kadm-input kadm-input--compact"
                            maxLength={48}
                            value={draft.name}
                            onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                          />
                        </label>
                        <label className="kadm-field">
                          <span className="kadm-field__label">Badge</span>
                          <input
                            type="text"
                            className="kadm-input kadm-input--compact"
                            maxLength={16}
                            value={draft.badge}
                            onChange={(e) => setDraft({ ...draft, badge: e.target.value })}
                          />
                        </label>
                        <label className="kadm-field">
                          <span className="kadm-field__label">Color</span>
                          <div style={{ display: "flex", gap: 6 }}>
                            <input
                              type="color"
                              value={/^#[0-9a-fA-F]{6}$/.test(draft.color) ? draft.color : "#38BDF8"}
                              onChange={(e) => setDraft({ ...draft, color: e.target.value })}
                              style={{ width: 34, height: 32, padding: 2, borderRadius: 6, border: "1px solid var(--field-line)", background: "var(--field-high)" }}
                            />
                            <input
                              type="text"
                              className="kadm-input kadm-input--compact"
                              value={draft.color}
                              onChange={(e) => setDraft({ ...draft, color: e.target.value })}
                            />
                          </div>
                        </label>
                        <label className="kadm-field">
                          <span className="kadm-field__label">Archetype Template</span>
                          <select
                            className="kadm-select"
                            value={draft.archetype}
                            onChange={(e) => applyArchetypeTemplate(e.target.value)}
                          >
                            {archetypes.map((a) => (
                              <option key={a.key} value={a.key}>{a.label}</option>
                            ))}
                          </select>
                        </label>
                        <label className="kadm-field kadm-field--full">
                          <span className="kadm-field__label">Personality Prompt (English)</span>
                          <textarea
                            className="kadm-textarea"
                            rows={2}
                            maxLength={400}
                            value={draft.bio_prompt}
                            onChange={(e) => setDraft({ ...draft, bio_prompt: e.target.value })}
                          />
                        </label>
                        <label className="kadm-field">
                          <span className="kadm-field__label">Spice Level (1–3)</span>
                          <select
                            className="kadm-select"
                            value={draft.spice_level}
                            onChange={(e) => setDraft({ ...draft, spice_level: Number(e.target.value) })}
                          >
                            <option value={1}>1 · Mild</option>
                            <option value={2}>2 · Kick Chat</option>
                            <option value={3}>3 · Unfiltered</option>
                          </select>
                        </label>
                        <label className="kadm-field">
                          <span className="kadm-field__label">Activity Weight</span>
                          <input
                            type="number"
                            step="0.1"
                            min="0"
                            max="10"
                            className="kadm-input kadm-input--compact kadm-input--num"
                            value={draft.activity_weight}
                            onChange={(e) => setDraft({ ...draft, activity_weight: e.target.value })}
                          />
                        </label>
                        <label className="kadm-field">
                          <span className="kadm-field__label">Active Shift</span>
                          <select
                            className="kadm-select"
                            value={draft.shift}
                            onChange={(e) => setDraft({ ...draft, shift: e.target.value as PersonaShift })}
                          >
                            <option value="any">Anytime</option>
                            <option value="day">Day Shift</option>
                            <option value="night">Night Owl</option>
                          </select>
                        </label>
                        <label className="kadm-field">
                          <span className="kadm-field__label">Lowercase %</span>
                          <input
                            type="number"
                            min="0"
                            max="100"
                            className="kadm-input kadm-input--compact kadm-input--num"
                            value={draft.lowercasePct}
                            onChange={(e) => setDraft({ ...draft, lowercasePct: e.target.value })}
                          />
                        </label>
                        <label className="kadm-field kadm-field--full">
                          <span className="kadm-field__label">Favorite Slots (comma-separated)</span>
                          <input
                            type="text"
                            className="kadm-input kadm-input--compact"
                            value={draft.favSlots}
                            onChange={(e) => setDraft({ ...draft, favSlots: e.target.value })}
                          />
                        </label>
                        <label className="kadm-field">
                          <span className="kadm-field__label">Speech Tics</span>
                          <input
                            type="text"
                            className="kadm-input kadm-input--compact"
                            placeholder="fr, bro, cooked"
                            value={draft.tics}
                            onChange={(e) => setDraft({ ...draft, tics: e.target.value })}
                          />
                        </label>
                        <label className="kadm-field">
                          <span className="kadm-field__label">Emoji Pool</span>
                          <input
                            type="text"
                            className="kadm-input kadm-input--compact"
                            value={draft.emojiPool}
                            onChange={(e) => setDraft({ ...draft, emojiPool: e.target.value })}
                          />
                        </label>
                        <label className="kadm-switch-label kadm-field--full">
                          <input
                            type="checkbox"
                            checked={draft.allowEmotes}
                            onChange={(e) => setDraft({ ...draft, allowEmotes: e.target.checked })}
                          />
                          <span>Allow 7TV / Blobcat emotes</span>
                        </label>
                      </div>
                      <div className="kadm-form-foot" style={{ justifyContent: "space-between", marginTop: 8 }}>
                        <button
                          type="button"
                          className="kadm-btn kadm-btn--danger kadm-btn--xs"
                          onClick={() => void handleDelete(p)}
                        >
                          <IconTrash size={12} />
                          <span>Delete</span>
                        </button>
                        <div style={{ display: "flex", gap: 6 }}>
                          <button
                            type="button"
                            className="kadm-btn kadm-btn--ghost kadm-btn--xs"
                            onClick={() => {
                              setEditingId(null);
                              setDraft(null);
                            }}
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            className="kadm-btn kadm-btn--primary kadm-btn--xs"
                            disabled={saving}
                            onClick={() => void handleSaveEdit(p.id)}
                          >
                            <IconCheck size={12} />
                            <span>{saving ? "Saving…" : "Save Persona"}</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
