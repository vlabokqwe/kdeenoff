import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { adminApi, errorCode } from "../../lib/api";
import type { AdminPermission } from "../../lib/types";
import { useSession } from "../../state/session";
import {
  IconCheck,
  IconPlus,
  IconRefresh,
  IconShield,
  IconTrash,
} from "./AdminIcons";
import type {
  AdminRoleDefinition,
  PermissionCatalogItem,
  ToastKind,
} from "./adminTypes";

interface RolesTabProps {
  notify: (text: string, kind?: ToastKind) => void;
  onChanged: () => void;
}

interface RoleTemplate {
  key: string;
  label: string;
  name: string;
  badge: string;
  color: string;
  description: string;
  permissions: AdminPermission[];
}

const ROLE_TEMPLATES: readonly RoleTemplate[] = [
  {
    key: "chat-mod",
    label: "Chat Moderator",
    name: "Chat Moderator",
    badge: "MOD",
    color: "#38BDF8",
    description: "Edit, pin, and delete messages in Followers Chat.",
    permissions: ["chat_moderate"],
  },
  {
    key: "chat-manager",
    label: "Chat & Bridge Manager",
    name: "Chat & Bridge Manager",
    badge: "MOD",
    color: "#5865F2",
    description: "Moderate Followers Chat, compose bridge messages, and manage chat gate settings.",
    permissions: ["chat_moderate", "chat_studio"],
  },
  {
    key: "co-streamer",
    label: "Co-Streamer",
    name: "Co-Streamer",
    badge: "STREAMER",
    color: "#53FC18",
    description: "Run raffles on the Streamer Overlay, moderate chat, and publish channel news.",
    permissions: ["raffles", "chat_moderate", "news"],
  },
  {
    key: "news-editor",
    label: "News Editor",
    name: "News Editor",
    badge: "NEWS",
    color: "#A78BFA",
    description: "Create, edit, reorder, and hide cards in Channel News.",
    permissions: ["news"],
  },
];

function slugifyName(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "-")
    .replace(/^[-_]+|[-_]+$/g, "")
    .slice(0, 32);
}

export function RolesTab({ notify, onChanged }: RolesTabProps) {
  const { refreshAccount } = useSession();

  const [roles, setRoles] = useState<AdminRoleDefinition[]>([]);
  const [catalog, setCatalog] = useState<PermissionCatalogItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [mode, setMode] = useState<"edit" | "create">("edit");
  const [selectedSlug, setSelectedSlug] = useState<string>("streamer");

  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugTouched, setSlugTouched] = useState(false);
  const [description, setDescription] = useState("");
  const [badge, setBadge] = useState("");
  const [color, setColor] = useState("#38BDF8");
  const [permissions, setPermissions] = useState<AdminPermission[]>([]);

  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const permLabelMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const item of catalog) map.set(item.key, item.label);
    return map;
  }, [catalog]);

  const loadRoles = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminApi<{
        roles?: AdminRoleDefinition[];
        permissionCatalog?: PermissionCatalogItem[];
      }>("/api/admin/roles");
      const nextRoles = Array.isArray(res.roles) ? res.roles : [];
      setRoles(nextRoles);
      if (Array.isArray(res.permissionCatalog)) {
        setCatalog(res.permissionCatalog);
      }
      setSelectedSlug((cur) =>
        nextRoles.some((r) => r.slug === cur) ? cur : (nextRoles[1]?.slug || nextRoles[0]?.slug || "streamer"),
      );
    } catch (err) {
      notify(`Failed to load roles: ${errorCode(err)}`, "error");
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    void loadRoles();
  }, [loadRoles]);

  const selectedRole = useMemo(
    () => roles.find((r) => r.slug === selectedSlug) || null,
    [roles, selectedSlug],
  );

  const hydrateFromRole = useCallback((role: AdminRoleDefinition) => {
    setMode("edit");
    setSelectedSlug(role.slug);
    setName(role.name);
    setSlug(role.slug);
    setSlugTouched(true);
    setDescription(role.description || "");
    setBadge(role.badge || "");
    setColor(role.color || "");
    setPermissions([...role.permissions]);
    setConfirmDelete(false);
  }, []);

  useEffect(() => {
    if (mode === "edit" && selectedRole) {
      setName(selectedRole.name);
      setSlug(selectedRole.slug);
      setSlugTouched(true);
      setDescription(selectedRole.description || "");
      setBadge(selectedRole.badge || "");
      setColor(selectedRole.color || "");
      setPermissions([...selectedRole.permissions]);
      setConfirmDelete(false);
    }
  }, [mode, selectedRole]);

  const startCreate = (tpl?: RoleTemplate) => {
    setMode("create");
    setConfirmDelete(false);
    if (tpl) {
      setName(tpl.name);
      setSlug(slugifyName(tpl.name));
      setSlugTouched(false);
      setDescription(tpl.description);
      setBadge(tpl.badge);
      setColor(tpl.color);
      setPermissions([...tpl.permissions]);
    } else {
      setName("");
      setSlug("");
      setSlugTouched(false);
      setDescription("");
      setBadge("");
      setColor("#38BDF8");
      setPermissions(["chat_moderate"]);
    }
  };

  const togglePermission = (key: AdminPermission) => {
    setPermissions((prev) =>
      prev.includes(key) ? prev.filter((p) => p !== key) : [...prev, key],
    );
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    if (cleanName.length < 2) {
      notify("Role name must be at least 2 characters", "error");
      return;
    }
    if (permissions.length === 0) {
      notify("Select at least one permission for this role", "error");
      return;
    }

    setSaving(true);
    try {
      if (mode === "create") {
        const res = await adminApi<{
          ok?: boolean;
          role?: AdminRoleDefinition;
          roles?: AdminRoleDefinition[];
        }>("/api/admin/roles", {
          method: "POST",
          body: {
            name: cleanName,
            slug: slug.trim() || slugifyName(cleanName),
            description: description.trim(),
            badge: badge.trim().toUpperCase(),
            color: color.trim(),
            permissions,
          },
        });
        if (Array.isArray(res.roles)) setRoles(res.roles);
        if (res.role) hydrateFromRole(res.role);
        await refreshAccount();
        onChanged();
        notify(`Created role "${cleanName}"`, "success");
      } else if (selectedRole && !selectedRole.isLocked) {
        const res = await adminApi<{
          ok?: boolean;
          role?: AdminRoleDefinition;
          roles?: AdminRoleDefinition[];
        }>(`/api/admin/roles/${encodeURIComponent(selectedRole.slug)}`, {
          method: "PATCH",
          body: {
            name: cleanName,
            description: description.trim(),
            badge: badge.trim().toUpperCase(),
            color: color.trim(),
            permissions,
          },
        });
        if (Array.isArray(res.roles)) setRoles(res.roles);
        if (res.role) hydrateFromRole(res.role);
        await refreshAccount();
        onChanged();
        notify(`Updated role "${cleanName}"`, "success");
      }
    } catch (err) {
      notify(`Could not save role: ${errorCode(err)}`, "error");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!selectedRole || selectedRole.isSystem) return;
    setDeleting(true);
    try {
      const res = await adminApi<{
        ok?: boolean;
        reassignedUsers?: number;
        roles?: AdminRoleDefinition[];
      }>(`/api/admin/roles/${encodeURIComponent(selectedRole.slug)}`, {
        method: "DELETE",
      });
      const nextRoles = Array.isArray(res.roles) ? res.roles : [];
      setRoles(nextRoles);
      setConfirmDelete(false);
      const fallback = nextRoles.find((r) => r.slug === "streamer") || nextRoles[0];
      if (fallback) hydrateFromRole(fallback);
      await refreshAccount();
      onChanged();
      notify(
        res.reassignedUsers
          ? `Deleted role "${selectedRole.name}" (${res.reassignedUsers} users reverted to Player)`
          : `Deleted role "${selectedRole.name}"`,
        "success",
      );
    } catch (err) {
      notify(`Could not delete role: ${errorCode(err)}`, "error");
    } finally {
      setDeleting(false);
    }
  };

  const isLockedRole = mode === "edit" && Boolean(selectedRole?.isLocked);

  return (
    <div className="kadm-stack">
      <div className="kadm-toolbar">
        <div>
          <h2 className="kadm-section-title">Staff Roles &amp; Permissions Studio</h2>
          <p className="kadm-muted">
            Create custom roles like Streamer and choose exact access across chat editing, raffles, news, leaderboards, and users.
          </p>
        </div>
        <div className="kadm-toolbar__actions">
          <button
            type="button"
            className="kadm-btn kadm-btn--primary kadm-btn--sm"
            onClick={() => startCreate()}
          >
            <IconPlus size={14} />
            <span>New Role</span>
          </button>
          <button
            type="button"
            className="kadm-btn kadm-btn--secondary kadm-btn--sm"
            onClick={() => void loadRoles()}
          >
            <IconRefresh size={14} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      <div className="kadm-chat-studio">
        {/* Left: Roles Directory */}
        <div className="kadm-card kadm-panel">
          <div className="kadm-panel__head">
            <h3 className="kadm-panel__title">Roles ({roles.length})</h3>
          </div>

          {loading && roles.length === 0 ? (
            <p className="kadm-muted">Loading roles…</p>
          ) : (
            <div className="kadm-role-list">
              {roles.map((r) => {
                const active = mode === "edit" && selectedSlug === r.slug;
                return (
                  <button
                    key={r.slug}
                    type="button"
                    className={`kadm-role-card${active ? " is-active" : ""}`}
                    onClick={() => hydrateFromRole(r)}
                  >
                    <div className="kadm-role-card__top">
                      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                        {r.color && (
                          <span
                            className="kadm-role-dot"
                            style={{ background: r.color }}
                            aria-hidden="true"
                          />
                        )}
                        <strong>{r.name}</strong>
                        <code className="kadm-code">{r.slug}</code>
                        {r.badge && (
                          <span className="kadm-badge kadm-badge--info">{r.badge}</span>
                        )}
                        {r.isSystem ? (
                          <span className="kadm-badge kadm-badge--muted">System</span>
                        ) : (
                          <span className="kadm-badge kadm-badge--live">Custom</span>
                        )}
                      </div>
                      <span className="kadm-subtext">
                        {r.userCount ?? 0} {r.userCount === 1 ? "user" : "users"}
                      </span>
                    </div>
                    {r.description && (
                      <span className="kadm-subtext" style={{ textAlign: "left" }}>
                        {r.description}
                      </span>
                    )}
                    <div className="kadm-meta-pills">
                      {r.slug === "admin" ? (
                        <span className="kadm-meta-pill">All Admin Functions + Role Management</span>
                      ) : r.permissions.length === 0 ? (
                        <span className="kadm-meta-pill">Public Player Only</span>
                      ) : (
                        r.permissions.map((perm) => (
                          <span key={perm} className="kadm-meta-pill">
                            {permLabelMap.get(perm) || perm}
                          </span>
                        ))
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Right: Create / Edit Role Editor */}
        <div className="kadm-card kadm-panel">
          <div className="kadm-panel__head">
            <h3 className="kadm-panel__title">
              <IconShield size={15} />{" "}
              {mode === "create"
                ? "Create Custom Role"
                : selectedRole
                  ? `Configure: ${selectedRole.name}`
                  : "Role Editor"}
            </h3>
            {mode === "edit" && (
              <button
                type="button"
                className="kadm-btn kadm-btn--ghost kadm-btn--xs"
                onClick={() => startCreate()}
              >
                <IconPlus size={13} />
                <span>Create Custom</span>
              </button>
            )}
          </div>

          {mode === "create" && (
            <div className="kadm-field" style={{ marginBottom: 14 }}>
              <span className="kadm-field__label">Starter Templates</span>
              <div className="kadm-persona-chips">
                {ROLE_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.key}
                    type="button"
                    className="kadm-btn kadm-btn--secondary kadm-btn--xs"
                    onClick={() => startCreate(tpl)}
                  >
                    {tpl.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {isLockedRole && selectedRole ? (
            <div className="kadm-stack-sm">
              <p className="kadm-muted" style={{ margin: 0 }}>
                {selectedRole.slug === "admin"
                  ? "The built-in Admin role always has unrestricted access to every studio, user action, and role setting."
                  : "The built-in Player role is the default community account level with no admin panel permissions."}
              </p>
              <div className="kadm-kv-summary">
                <div>
                  <span className="kadm-mini-label">Role Slug</span>
                  <strong>{selectedRole.slug}</strong>
                </div>
                <div>
                  <span className="kadm-mini-label">Assigned Accounts</span>
                  <strong>{selectedRole.userCount ?? 0}</strong>
                </div>
              </div>
              <div>
                <button
                  type="button"
                  className="kadm-btn kadm-btn--primary kadm-btn--sm"
                  onClick={() => startCreate()}
                >
                  <IconPlus size={14} />
                  <span>Create Custom Role</span>
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={(e) => void handleSave(e)} className="kadm-stack-sm">
              <div className="kadm-form-grid">
                <label className="kadm-field">
                  <span className="kadm-field__label">Role Name</span>
                  <input
                    type="text"
                    className="kadm-input"
                    maxLength={40}
                    placeholder="e.g. Chat Moderator"
                    value={name}
                    onChange={(e) => {
                      const next = e.target.value;
                      setName(next);
                      if (mode === "create" && !slugTouched) {
                        setSlug(slugifyName(next));
                      }
                    }}
                  />
                </label>

                <label className="kadm-field">
                  <span className="kadm-field__label">Role Slug</span>
                  <input
                    type="text"
                    className="kadm-input"
                    maxLength={32}
                    placeholder="chat-moderator"
                    value={slug}
                    disabled={mode === "edit"}
                    onChange={(e) => {
                      setSlugTouched(true);
                      setSlug(e.target.value.toLowerCase());
                    }}
                  />
                  <span className="kadm-field__hint">
                    {mode === "edit"
                      ? "Role slug cannot be changed after creation."
                      : "Lowercase letters, numbers, hyphens, or underscores."}
                  </span>
                </label>

                <label className="kadm-field">
                  <span className="kadm-field__label">Followers Chat Badge (Optional)</span>
                  <input
                    type="text"
                    className="kadm-input"
                    maxLength={16}
                    placeholder="e.g. MOD, CHAT, STAFF"
                    value={badge}
                    onChange={(e) => setBadge(e.target.value.toUpperCase())}
                  />
                  <span className="kadm-field__hint">
                    Shown next to this role&apos;s name in Followers Chat.
                  </span>
                </label>

                <label className="kadm-field">
                  <span className="kadm-field__label">Badge &amp; Name Color</span>
                  <div style={{ display: "flex", gap: 8 }}>
                    <input
                      type="color"
                      value={/^#[0-9a-fA-F]{6}$/.test(color) ? color : "#38BDF8"}
                      onChange={(e) => setColor(e.target.value)}
                      style={{
                        width: 42,
                        height: 38,
                        padding: 2,
                        borderRadius: 8,
                        border: "1px solid var(--field-line)",
                        background: "var(--field-high)",
                      }}
                    />
                    <input
                      type="text"
                      className="kadm-input"
                      placeholder="#38BDF8"
                      value={color}
                      onChange={(e) => setColor(e.target.value)}
                    />
                    {color && (
                      <button
                        type="button"
                        className="kadm-btn kadm-btn--ghost kadm-btn--xs"
                        onClick={() => setColor("")}
                      >
                        Clear
                      </button>
                    )}
                  </div>
                </label>

                <label className="kadm-field kadm-field--full">
                  <span className="kadm-field__label">Description</span>
                  <input
                    type="text"
                    className="kadm-input"
                    maxLength={160}
                    placeholder="Briefly describe what staff with this role manage…"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                  />
                </label>
              </div>

              <div className="kadm-subpanel">
                <div className="kadm-subpanel__head">
                  <strong>Allowed Admin Functions ({permissions.length}/{catalog.length})</strong>
                  <div style={{ display: "flex", gap: 6 }}>
                    <button
                      type="button"
                      className="kadm-btn kadm-btn--ghost kadm-btn--xs"
                      onClick={() => setPermissions(catalog.map((c) => c.key))}
                    >
                      Select All
                    </button>
                    <button
                      type="button"
                      className="kadm-btn kadm-btn--ghost kadm-btn--xs"
                      onClick={() => setPermissions([])}
                    >
                      Clear
                    </button>
                  </div>
                </div>

                <div style={{ display: "grid", gap: 8 }}>
                  {catalog.map((item) => {
                    const checked = permissions.includes(item.key);
                    return (
                      <label key={item.key} className="kadm-switch-row">
                        <div>
                          <strong>{item.label}</strong>
                          <span className="kadm-field__hint">{item.description}</span>
                        </div>
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => togglePermission(item.key)}
                        />
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="kadm-form-foot">
                <button
                  type="submit"
                  className="kadm-btn kadm-btn--primary kadm-btn--sm"
                  disabled={saving || permissions.length === 0 || name.trim().length < 2}
                >
                  <IconCheck size={14} />
                  <span>
                    {saving
                      ? "Saving…"
                      : mode === "create"
                        ? "Create Role"
                        : "Save Role"}
                  </span>
                </button>
              </div>

              {mode === "edit" && selectedRole && !selectedRole.isSystem && (
                <div className="kadm-danger-box" style={{ marginTop: 8 }}>
                  <div>
                    <strong>Delete Custom Role</strong>
                    <span className="kadm-field__hint">
                      {(selectedRole.userCount ?? 0) > 0
                        ? `${selectedRole.userCount} assigned account(s) will revert to Player.`
                        : "Removes this role definition permanently."}
                    </span>
                  </div>
                  <div className="kadm-row-actions">
                    {confirmDelete ? (
                      <>
                        <button
                          type="button"
                          className="kadm-btn kadm-btn--danger kadm-btn--xs"
                          disabled={deleting}
                          onClick={() => void handleDelete()}
                        >
                          {deleting ? "Deleting…" : "Confirm Delete"}
                        </button>
                        <button
                          type="button"
                          className="kadm-btn kadm-btn--ghost kadm-btn--xs"
                          disabled={deleting}
                          onClick={() => setConfirmDelete(false)}
                        >
                          Cancel
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        className="kadm-btn kadm-btn--danger kadm-btn--xs"
                        onClick={() => setConfirmDelete(true)}
                      >
                        <IconTrash size={13} />
                        <span>Delete Role</span>
                      </button>
                    )}
                  </div>
                </div>
              )}
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
