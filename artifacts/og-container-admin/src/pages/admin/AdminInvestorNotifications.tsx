import { useCallback, useEffect, useMemo, useState } from "react"
import { AdminLayout } from "@/components/admin/AdminLayout"
import { api } from "@/lib/api"
import { notify } from "@/lib/notify"
import { Bell, CalendarClock, Check, Clock3, Loader2, Pencil, Plus, Search, Send, ShieldCheck, ToggleLeft, ToggleRight } from "lucide-react"

type Template = {
  key: string
  title: string
  body: string
  category: string
  href: string
  manual_campaign: boolean
}

type Investor = { id: number; name: string; email: string }
type Audience = "all_investors" | "verified_investors" | "pending_kyc" | "active_investors" | "individual"

type Campaign = {
  id: number
  template_key: string
  title: string
  body: string
  category: string
  href: string
  target_type: Audience
  target_user_id: number | null
  target_user?: Investor | null
  scheduled_at: string | null
  enabled: boolean
  status: string
  recipient_count: number
  events_count: number
  delivered_count: number
  created_at: string
  sent_at: string | null
}

type FormState = {
  template_key: string
  title: string
  body: string
  target_type: Audience
  target_user_id: string
  scheduled_at: string
  enabled: boolean
}

const AUDIENCES: { value: Audience; label: string }[] = [
  { value: "all_investors", label: "All active investors" },
  { value: "verified_investors", label: "KYC-verified investors" },
  { value: "pending_kyc", label: "Investors awaiting KYC" },
  { value: "active_investors", label: "Investors with active positions" },
  { value: "individual", label: "One investor" },
]

const INDIVIDUAL_ONLY_TEMPLATES = new Set([
  "vip_status_upgraded",
  "diamond_membership_unlocked",
  "exclusive_reward_unlocked",
  "investment_milestone_achieved",
])

const EMPTY_FORM: FormState = {
  template_key: "",
  title: "",
  body: "",
  target_type: "all_investors",
  target_user_id: "",
  scheduled_at: "",
  enabled: false,
}

function toLocalDateTime(iso: string | null | undefined) {
  if (!iso) return ""
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ""
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16)
}

function formatDate(iso: string | null | undefined) {
  if (!iso) return "Not scheduled"
  const date = new Date(iso)
  return Number.isNaN(date.getTime()) ? "Not scheduled" : date.toLocaleString()
}

function statusLabel(status: string) {
  return status.replace(/_/g, " ").replace(/\b\w/g, letter => letter.toUpperCase())
}

export default function AdminInvestorNotifications() {
  const [campaigns, setCampaigns] = useState<Campaign[]>([])
  const [templates, setTemplates] = useState<Template[]>([])
  const [investors, setInvestors] = useState<Investor[]>([])
  const [investorSearch, setInvestorSearch] = useState("")
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [showForm, setShowForm] = useState(false)
  const [editing, setEditing] = useState<Campaign | null>(null)
  const [form, setForm] = useState<FormState>(EMPTY_FORM)

  const manualTemplates = useMemo(
    () => templates.filter(template => template.manual_campaign),
    [templates],
  )
  const requiresIndividual = INDIVIDUAL_ONLY_TEMPLATES.has(form.template_key)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [campaignResponse, catalogResponse] = await Promise.all([
        api.get<any>("/api/admin/investor-notification-campaigns"),
        api.get<any>("/api/admin/investor-notification-campaigns/catalog"),
      ])
      setCampaigns(Array.isArray(campaignResponse?.data) ? campaignResponse.data : [])
      setTemplates(Array.isArray(catalogResponse?.data) ? catalogResponse.data : [])
    } catch (error: any) {
      notify.error(error?.message || "Could not load investor notifications")
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { void load() }, [load])

  const loadInvestors = useCallback(async (search = "") => {
    try {
      const response = await api.get<any>("/api/admin/investor-notification-campaigns/investors", {
        search: search || undefined,
      })
      setInvestors(Array.isArray(response?.data) ? response.data : [])
    } catch (error: any) {
      notify.error(error?.message || "Could not search investors")
    }
  }, [])

  function openCreate() {
    setEditing(null)
    const defaultTemplate = manualTemplates.find(template => template.key === "official_og_exports_notice")
      ?? manualTemplates[0]
    setForm({ ...EMPTY_FORM, template_key: defaultTemplate?.key ?? "" })
    setShowForm(true)
  }

  function openEdit(campaign: Campaign) {
    setEditing(campaign)
    setForm({
      template_key: campaign.template_key,
      title: campaign.title,
      body: campaign.body,
      target_type: campaign.target_type,
      target_user_id: campaign.target_user_id ? String(campaign.target_user_id) : "",
      scheduled_at: toLocalDateTime(campaign.scheduled_at),
      enabled: campaign.enabled,
    })
    setShowForm(true)
    if (campaign.target_type === "individual") void loadInvestors("")
  }

  function changeTemplate(key: string) {
    const template = manualTemplates.find(item => item.key === key)
    const target_type = INDIVIDUAL_ONLY_TEMPLATES.has(key) ? "individual" : form.target_type
    setForm(current => ({
      ...current,
      template_key: key,
      title: template?.title ?? "",
      body: template?.body ?? "",
      target_type,
    }))
    if (target_type === "individual") void loadInvestors("")
  }

  async function saveCampaign(event: React.FormEvent) {
    event.preventDefault()
    if (!form.template_key || !form.title.trim() || !form.body.trim()) {
      notify.error("Choose a template and enter a title and message")
      return
    }
    if (form.target_type === "individual" && !form.target_user_id) {
      notify.error("Choose an investor")
      return
    }

    const payload = {
      template_key: form.template_key,
      title: form.title.trim(),
      body: form.body.trim(),
      target_type: form.target_type,
      target_user_id: form.target_type === "individual" ? Number(form.target_user_id) : null,
      scheduled_at: form.scheduled_at ? new Date(form.scheduled_at).toISOString() : null,
      enabled: form.enabled,
    }

    setSaving(true)
    try {
      if (editing) {
        await api.put(`/api/admin/investor-notification-campaigns/${editing.id}`, payload)
        notify.success(form.enabled ? "Notification schedule updated" : "Notification paused")
      } else {
        await api.post("/api/admin/investor-notification-campaigns", payload)
        notify.success(form.enabled ? "Notification scheduled" : "Draft saved")
      }
      setShowForm(false)
      setEditing(null)
      await load()
    } catch (error: any) {
      notify.error(error?.message || "Could not save notification")
    } finally {
      setSaving(false)
    }
  }

  async function toggleCampaign(campaign: Campaign) {
    const enabled = !campaign.enabled
    try {
      await api.put(`/api/admin/investor-notification-campaigns/${campaign.id}`, {
        template_key: campaign.template_key,
        title: campaign.title,
        body: campaign.body,
        target_type: campaign.target_type,
        target_user_id: campaign.target_user_id,
        scheduled_at: campaign.scheduled_at,
        enabled,
      })
      notify.success(enabled ? "Notification enabled" : "Notification paused")
      await load()
    } catch (error: any) {
      notify.error(error?.message || "Could not update notification")
    }
  }

  async function searchInvestors(value: string) {
    setInvestorSearch(value)
    await loadInvestors(value)
  }

  return (
    <AdminLayout title="Investor Notifications" subtitle="Manage scheduled push messages and investor audiences">
      <div className="space-y-5 p-5 md:p-6">
        <section className="rounded-xl border border-border bg-white p-4 md:p-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-900">
                <Bell className="h-5 w-5" />
              </div>
              <div>
                <h2 className="font-semibold text-foreground">Investor push campaigns</h2>
                <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
                  Use approved announcement templates for one investor or an investor group. Financial, KYC and shipment status alerts are sent only from verified account events.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={openCreate}
              disabled={!manualTemplates.length}
              className="flex items-center gap-2 rounded-lg bg-[#0F3D2E] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
            >
              <Plus className="h-4 w-4" /> New notification
            </button>
          </div>
        </section>

        <section className="rounded-xl border border-border bg-white">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-4 md:px-5">
            <div>
              <h2 className="font-semibold">Campaign history</h2>
              <p className="text-xs text-muted-foreground">Recipient counts and confirmed push acceptance are shown separately.</p>
            </div>
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <ShieldCheck className="h-4 w-4 text-emerald-700" />
              Admin access only
            </div>
          </div>

          {loading ? (
            <div className="flex items-center justify-center gap-2 py-12 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" /> Loading campaigns…
            </div>
          ) : campaigns.length === 0 ? (
            <div className="py-14 text-center">
              <Bell className="mx-auto h-8 w-8 text-muted-foreground/50" />
              <p className="mt-3 font-medium">No investor campaigns yet</p>
              <p className="mt-1 text-sm text-muted-foreground">Create a campaign to schedule an approved investor notice.</p>
            </div>
          ) : (
            <div className="divide-y divide-border">
              {campaigns.map(campaign => (
                <article key={campaign.id} className="flex flex-col gap-4 p-4 md:flex-row md:items-center md:justify-between md:px-5">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-semibold">{campaign.title}</h3>
                      <span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                        campaign.status === "sent" ? "bg-emerald-50 text-emerald-800"
                          : campaign.enabled ? "bg-blue-50 text-blue-800"
                            : "bg-stone-100 text-stone-700"
                      }`}>
                        {statusLabel(campaign.status)}
                      </span>
                    </div>
                    <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{campaign.body}</p>
                    <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-xs text-muted-foreground">
                      <span className="inline-flex items-center gap-1.5"><CalendarClock className="h-3.5 w-3.5" /> {formatDate(campaign.scheduled_at)}</span>
                      <span>{AUDIENCES.find(item => item.value === campaign.target_type)?.label ?? campaign.target_type}</span>
                      <span>{campaign.events_count ?? 0} targeted</span>
                      <span>{campaign.delivered_count ?? 0} push accepted</span>
                    </div>
                  </div>
                  {!["sent", "sending"].includes(campaign.status) && (
                    <div className="flex shrink-0 items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void toggleCampaign(campaign)}
                        className="rounded-lg border border-border p-2 text-muted-foreground hover:bg-muted"
                        title={campaign.enabled ? "Pause campaign" : "Enable campaign"}
                        aria-label={campaign.enabled ? "Pause campaign" : "Enable campaign"}
                      >
                        {campaign.enabled ? <ToggleRight className="h-5 w-5 text-emerald-700" /> : <ToggleLeft className="h-5 w-5" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => openEdit(campaign)}
                        className="flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm font-medium hover:bg-muted"
                      >
                        <Pencil className="h-4 w-4" /> Edit
                      </button>
                    </div>
                  )}
                  {campaign.status === "sent" && campaign.sent_at && (
                    <span className="flex shrink-0 items-center gap-1.5 text-xs text-emerald-800">
                      <Check className="h-4 w-4" /> Sent {formatDate(campaign.sent_at)}
                    </span>
                  )}
                </article>
              ))}
            </div>
          )}
        </section>

        {showForm && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-3 md:p-6">
            <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-border bg-white shadow-2xl">
              <div className="flex items-start justify-between border-b border-border p-5">
                <div>
                  <h2 className="text-lg font-semibold">{editing ? "Edit notification" : "Create notification"}</h2>
                  <p className="mt-1 text-sm text-muted-foreground">Approved manual notices only. Transaction and shipment events remain backend-controlled.</p>
                </div>
                <button type="button" onClick={() => setShowForm(false)} className="rounded-lg px-2 py-1 text-xl text-muted-foreground hover:bg-muted" aria-label="Close">×</button>
              </div>

              <form onSubmit={saveCampaign} className="space-y-4 p-5">
                <label className="block space-y-1.5 text-sm font-medium">
                  Notification template
                  <select
                    value={form.template_key}
                    onChange={event => changeTemplate(event.target.value)}
                    className="w-full rounded-lg border border-border bg-white px-3 py-2.5 font-normal"
                    required
                  >
                    {manualTemplates.map(template => (
                      <option key={template.key} value={template.key}>{template.title}</option>
                    ))}
                  </select>
                </label>

                <label className="block space-y-1.5 text-sm font-medium">
                  Title
                  <input
                    value={form.title}
                    onChange={event => setForm(current => ({ ...current, title: event.target.value }))}
                    maxLength={120}
                    className="w-full rounded-lg border border-border px-3 py-2.5 font-normal"
                    required
                  />
                </label>

                <label className="block space-y-1.5 text-sm font-medium">
                  Message
                  <textarea
                    value={form.body}
                    onChange={event => setForm(current => ({ ...current, body: event.target.value }))}
                    rows={4}
                    maxLength={1500}
                    className="w-full resize-y rounded-lg border border-border px-3 py-2.5 font-normal"
                    required
                  />
                </label>

                <div className="grid gap-4 md:grid-cols-2">
                  <label className="block space-y-1.5 text-sm font-medium">
                    Audience
                    <select
                      value={form.target_type}
                      onChange={event => {
                        const target_type = event.target.value as Audience
                        setForm(current => ({ ...current, target_type, target_user_id: "" }))
                        if (target_type === "individual") void loadInvestors("")
                      }}
                      className="w-full rounded-lg border border-border bg-white px-3 py-2.5 font-normal"
                    >
                      {AUDIENCES.filter(audience => !requiresIndividual || audience.value === "individual")
                        .map(audience => <option key={audience.value} value={audience.value}>{audience.label}</option>)}
                    </select>
                  </label>

                  {requiresIndividual && (
                    <p className="text-xs font-normal text-muted-foreground md:col-span-2">
                      This benefit notice must go to the specific investor who qualified.
                    </p>
                  )}

                  {form.target_type === "individual" && (
                    <div className="space-y-1.5 text-sm font-medium">
                      <label htmlFor="investor-search">Find investor</label>
                      <div className="relative">
                        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                        <input
                          id="investor-search"
                          value={investorSearch}
                          onChange={event => void searchInvestors(event.target.value)}
                          placeholder="Name or email"
                          className="w-full rounded-lg border border-border py-2.5 pl-9 pr-3 font-normal"
                        />
                      </div>
                      <select
                        value={form.target_user_id}
                        onChange={event => setForm(current => ({ ...current, target_user_id: event.target.value }))}
                        className="w-full rounded-lg border border-border bg-white px-3 py-2.5 font-normal"
                        required
                      >
                        <option value="">Select an investor</option>
                        {investors.map(investor => (
                          <option key={investor.id} value={investor.id}>{investor.name} — {investor.email}</option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>

                <label className="block space-y-1.5 text-sm font-medium">
                  Send date and time
                  <input
                    type="datetime-local"
                    value={form.scheduled_at}
                    onChange={event => setForm(current => ({ ...current, scheduled_at: event.target.value }))}
                    className="w-full rounded-lg border border-border px-3 py-2.5 font-normal"
                  />
                  <span className="block text-xs font-normal text-muted-foreground">Leave blank to send on the next scheduler check after enabling.</span>
                </label>

                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={form.enabled}
                    onChange={event => setForm(current => ({ ...current, enabled: event.target.checked }))}
                    className="h-4 w-4 accent-emerald-800"
                  />
                  Enable this campaign
                </label>

                <div className="flex flex-wrap justify-end gap-2 border-t border-border pt-4">
                  <button type="button" onClick={() => setShowForm(false)} className="rounded-lg border border-border px-4 py-2 text-sm font-medium hover:bg-muted">Cancel</button>
                  <button disabled={saving} type="submit" className="flex items-center gap-2 rounded-lg bg-[#0F3D2E] px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">
                    {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : form.enabled ? <Send className="h-4 w-4" /> : <Clock3 className="h-4 w-4" />}
                    {saving ? "Saving…" : form.enabled ? "Save schedule" : "Save draft"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </AdminLayout>
  )
}
