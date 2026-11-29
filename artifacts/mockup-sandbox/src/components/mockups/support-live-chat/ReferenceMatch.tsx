import React, { useRef, useState } from "react";
import "./_group.css";

const colors = {
  background: "#F8F7F3",
  card: "rgba(253, 253, 251, 0.96)",
  primary: "#0A3335",
  foreground: "#283833",
  muted: "#66756F",
  secondary: "#EFEDE6",
  border: "#DFDDD7",
  own: "#E3EEEC",
  chatSurface: "#EDF4F1",
};

type Attachment = { id: number; name: string; detail: string; kind: "image" | "document" };
type ChatMessage = { id: number; own: boolean; name: string; body: string; time: string };

const initialAttachments: Attachment[] = [
  { id: 1, name: "Shipment_update.jpg", detail: "Image attachment", kind: "image" },
  { id: 2, name: "Trade_documents.pdf", detail: "PDF attachment", kind: "document" },
];

const initialMessages: ChatMessage[] = [
  { id: 1, own: true, name: "You", body: "Hello — could you confirm the latest update for my shipment?", time: "10:42 AM" },
  { id: 2, own: false, name: "OG Exports Support", body: "Of course. We’re checking the latest information with our trade team and will share a confirmed update here.", time: "10:49 AM" },
  { id: 3, own: true, name: "You", body: "Thank you. I’ve added the documents for reference.", time: "10:52 AM" },
];

function Tab({ children, selected = false, onClick }: { children: React.ReactNode; selected?: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      style={{
        flex: 1,
        textAlign: "center",
        border: 0,
        borderRadius: 18,
        padding: "10px 6px",
        fontSize: 11,
        fontWeight: 700,
        color: selected ? "#F9F8F6" : colors.foreground,
        background: selected ? colors.primary : colors.secondary,
        cursor: "pointer",
        whiteSpace: "nowrap",
      }}
    >
      {children}
    </button>
  );
}

function Message({ own, name, body, time }: { own: boolean; name: string; body: string; time: string }) {
  return (
    <div style={{
      width: "88%",
      alignSelf: own ? "flex-end" : "flex-start",
      border: `1px solid ${colors.border}`,
      borderRadius: own ? "18px 18px 5px 18px" : "18px 18px 18px 5px",
      padding: "11px 13px 9px",
      background: own ? colors.own : colors.card,
      boxShadow: "0 5px 16px rgba(40,56,51,.045)",
    }}>
      <div style={{ color: own ? colors.muted : colors.primary, fontSize: 10, fontWeight: 750, marginBottom: 5 }}>{name}</div>
      <div style={{ color: colors.foreground, fontSize: 12, lineHeight: 1.48 }}>{body}</div>
      <div style={{ color: colors.muted, fontSize: 9, marginTop: 7, textAlign: "right" }}>{time}</div>
    </div>
  );
}

function PaperclipIcon({ size = 17 }: { size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m8.5 12.7 6.8-6.8a3.3 3.3 0 0 1 4.7 4.7l-9.2 9.2a5 5 0 0 1-7.1-7.1l9-9" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>;
}

function SendIcon() {
  return <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m21 3-7.2 18-3.5-7.3L3 10.2 21 3Z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" /><path d="M10.3 13.7 15 9" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>;
}

function AttachmentCard({ item, onRemove }: { item: Attachment; onRemove: () => void }) {
  return (
    <div style={{
      position: "relative",
      flex: "0 0 148px",
      height: 108,
      overflow: "hidden",
      border: `1px solid ${colors.border}`,
      borderRadius: 12,
      background: "#FBFAF7",
      display: "flex",
      flexDirection: "column",
    }}>
      <div style={{
        height: 55,
        margin: "7px 7px 0",
        borderRadius: 7,
        display: "grid",
        placeItems: "center",
        background: item.kind === "image"
          ? "linear-gradient(145deg, #d9e5df 0%, #eef0e9 43%, #bdcfc6 44%, #dfe7de 100%)"
          : "#F0EEE8",
      }}>
        {item.kind === "image" ? (
          <div style={{ width: 74, height: 28, borderRadius: 4, overflow: "hidden", border: "1px solid rgba(10,51,53,.14)", background: "linear-gradient(160deg,#a6c0b4 0 38%,#e5e3d9 39% 48%,#819a90 49% 55%,#d5d8cc 56%)", position: "relative" }}>
            <span style={{ position: "absolute", left: 7, right: 7, bottom: 4, height: 2, background: "rgba(255,255,255,.65)" }} />
          </div>
        ) : (
          <div style={{ width: 24, height: 30, borderRadius: 4, background: "#FBFAF7", border: `1px solid ${colors.border}`, display: "grid", placeItems: "center", color: colors.primary, fontSize: 7, fontWeight: 800 }}>PDF</div>
        )}
      </div>
      <div style={{ padding: "5px 24px 6px 9px", minWidth: 0 }}>
        <div title={item.name} style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", color: colors.foreground, fontSize: 9, fontWeight: 700 }}>{item.name}</div>
        <div style={{ marginTop: 2, color: colors.muted, fontSize: 8 }}>{item.detail}</div>
      </div>
      <button type="button" onClick={onRemove} aria-label={`Remove ${item.name}`} style={{
        position: "absolute", right: 5, bottom: 6, width: 19, height: 19, borderRadius: 50,
        display: "grid", placeItems: "center", padding: 0, border: `1px solid ${colors.border}`,
        color: colors.muted, background: "#fffefa", cursor: "pointer", fontSize: 13, lineHeight: 1,
      }}>×</button>
    </div>
  );
}

export function ReferenceMatch() {
  const [activeTab, setActiveTab] = useState("Live chat");
  const [attachments, setAttachments] = useState<Attachment[]>(initialAttachments);
  const [messages, setMessages] = useState<ChatMessage[]>(initialMessages);
  const [draft, setDraft] = useState("");
  const [notice, setNotice] = useState("");
  const fileInput = useRef<HTMLInputElement>(null);

  const sendMessage = () => {
    const text = draft.trim();
    if (!text) return;
    setMessages((current) => [...current, { id: Date.now(), own: true, name: "You", body: text, time: "11:05 AM" }]);
    setDraft("");
    setNotice("Message sent");
  };

  const addFiles = (files: FileList | null) => {
    if (!files?.length) return;
    const next = Array.from(files).map((file, index) => ({
      id: Date.now() + index,
      name: file.name,
      detail: file.type.startsWith("image/") ? "Image attachment" : "Document attachment",
      kind: file.type.startsWith("image/") ? "image" as const : "document" as const,
    }));
    setAttachments((current) => [...current, ...next]);
    setNotice(`${next.length} attachment${next.length === 1 ? "" : "s"} added`);
  };

  return (
    <main className="support-chat-group" style={{
      width: "100%",
      maxWidth: 402,
      height: "100dvh",
      minHeight: 720,
      margin: "0 auto",
      display: "flex",
      flexDirection: "column",
      color: colors.foreground,
      background: colors.background,
      overflow: "hidden",
    }}>
      <div style={{ padding: "10px 20px 4px", fontSize: 12, fontWeight: 700, flex: "0 0 auto" }}>10:52</div>
      <header style={{ padding: "13px 20px 12px", flex: "0 0 auto" }}>
        <div style={{ fontSize: 22, lineHeight: 1.2, fontWeight: 800 }}>Support</div>
        <div style={{ marginTop: 4, color: colors.muted, fontSize: 12 }}>Help Center, live chat, and support tickets</div>
      </header>
      <nav aria-label="Support sections" style={{ display: "flex", gap: 7, padding: "0 14px 12px", flex: "0 0 auto" }}>
        {["Help Center", "Live chat", "Tickets"].map((tab) => (
          <Tab key={tab} selected={activeTab === tab} onClick={() => { setActiveTab(tab); setNotice(""); }}>{tab}</Tab>
        ))}
      </nav>
      {activeTab === "Live chat" ? (
        <>
          <section style={{
            margin: "0 14px 8px", padding: "11px 13px", background: colors.card,
            border: `1px solid ${colors.border}`, borderRadius: 16, display: "flex",
            alignItems: "center", gap: 10, flex: "0 0 auto",
          }}>
            <div aria-hidden="true" style={{
              width: 38, height: 38, flex: "0 0 38px", borderRadius: "50%",
              background: colors.primary, color: "#F9F8F6", display: "grid", placeItems: "center",
              fontSize: 12, fontWeight: 800, letterSpacing: "-.6px",
            }}>OG</div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 13, fontWeight: 750 }}>OG Exports Support</div>
              <div style={{ marginTop: 3, color: colors.muted, fontSize: 10 }}>Messages with OG Exports support</div>
            </div>
          </section>

          <section aria-label="Conversation" style={{
            flex: 1, minHeight: 0, overflow: "auto", display: "flex", flexDirection: "column",
            gap: 9, padding: "9px 14px 10px", background: colors.chatSurface,
          }}>
            <div style={{ textAlign: "center", color: colors.muted, fontSize: 9, padding: "1px 0 2px" }}>TODAY</div>
            {messages.map((message) => <Message key={message.id} {...message} />)}
            <div style={{ alignSelf: "flex-end", marginTop: -3, color: colors.muted, fontSize: 9 }}>Delivered</div>
          </section>

          <footer style={{ padding: "9px 14px max(12px, env(safe-area-inset-bottom))", flex: "0 0 auto", background: colors.background }}>
            {attachments.length > 0 && (
              <div style={{ marginBottom: 8 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "0 2px 6px" }}>
                  <div style={{ fontSize: 10, fontWeight: 750, color: colors.foreground }}>Selected files</div>
                  <div style={{ color: colors.muted, fontSize: 9 }}>{attachments.length} selected</div>
                </div>
                <div style={{ display: "flex", gap: 7, overflowX: "auto", paddingBottom: 2 }}>
                  {attachments.map((item) => (
                    <AttachmentCard key={item.id} item={item} onRemove={() => setAttachments((current) => current.filter((attachment) => attachment.id !== item.id))} />
                  ))}
                </div>
              </div>
            )}
            <form onSubmit={(event) => { event.preventDefault(); sendMessage(); }} style={{
              display: "flex", alignItems: "center", gap: 7, padding: "6px 7px",
              borderRadius: 16, background: colors.card, border: `1px solid ${colors.border}`,
              boxShadow: "0 4px 14px rgba(40,56,51,.035)",
            }}>
              <input ref={fileInput} type="file" multiple accept="image/*,.pdf,.doc,.docx" onChange={(event) => { addFiles(event.currentTarget.files); event.currentTarget.value = ""; }} style={{ display: "none" }} />
              <button type="button" onClick={() => fileInput.current?.click()} aria-label="Attach files" style={{
                width: 31, height: 31, flex: "0 0 31px", border: 0, borderRadius: 11,
                background: colors.secondary, color: colors.primary, display: "grid", placeItems: "center", cursor: "pointer",
              }}><PaperclipIcon /></button>
              <input
                value={draft}
                onChange={(event) => { setDraft(event.target.value); setNotice(""); }}
                aria-label="Write a message to support"
                placeholder="Write a message to support…"
                style={{
                  minWidth: 0, flex: 1, height: 34, border: 0, outline: 0, background: "transparent",
                  color: colors.foreground, fontFamily: "inherit", fontSize: 11,
                }}
              />
              <button type="submit" aria-label="Send message" style={{
                minWidth: 39, height: 33, border: 0, borderRadius: 11, padding: "0 10px",
                background: colors.primary, color: "#F9F8F6", display: "flex", alignItems: "center",
                justifyContent: "center", gap: 5, cursor: "pointer",
              }}><SendIcon /><span style={{ fontSize: 10, fontWeight: 700 }}>Send</span></button>
            </form>
            <div aria-live="polite" style={{ height: 14, textAlign: "center", marginTop: 4, color: colors.muted, fontSize: 8 }}>{notice || "Your conversation stays here for easy reference."}</div>
          </footer>
        </>
      ) : (
        <section style={{
          margin: "3px 14px 14px", padding: 18, flex: 1, minHeight: 0,
          border: `1px solid ${colors.border}`, borderRadius: 18, background: colors.card,
          display: "flex", flexDirection: "column", justifyContent: "center", alignItems: "center", textAlign: "center",
        }}>
          <div style={{ width: 45, height: 45, borderRadius: 15, background: colors.secondary, color: colors.primary, display: "grid", placeItems: "center", fontWeight: 800, fontSize: 15 }}>
            {activeTab === "Help Center" ? "?" : "T"}
          </div>
          <div style={{ marginTop: 13, fontSize: 16, fontWeight: 750 }}>{activeTab === "Help Center" ? "How can we help?" : "Your support tickets"}</div>
          <div style={{ marginTop: 7, maxWidth: 245, color: colors.muted, fontSize: 12, lineHeight: 1.5 }}>
            {activeTab === "Help Center" ? "Browse guidance about your account, investments, and shipment updates." : "Track a request and keep its updates in one place."}
          </div>
          <button type="button" onClick={() => setActiveTab("Live chat")} style={{
            marginTop: 17, padding: "10px 16px", border: 0, borderRadius: 12, background: colors.primary,
            color: "#F9F8F6", fontWeight: 700, fontSize: 11, cursor: "pointer",
          }}>Return to live chat</button>
        </section>
      )}
    </main>
  );
}
