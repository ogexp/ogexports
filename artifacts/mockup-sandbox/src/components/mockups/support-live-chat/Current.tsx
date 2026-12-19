import React from "react";
import "./_group.css";

const colors = {
  background: "#F8F7F3",
  card: "rgba(253, 253, 251, 0.92)",
  primary: "#0A3335",
  foreground: "#283833",
  muted: "#40534C",
  secondary: "#EFEDE6",
  border: "#DFDDD7",
  own: "#E3EEEC",
};

function Tab({ children, selected = false }: { children: React.ReactNode; selected?: boolean }) {
  return (
    <div style={{
      flex: 1,
      textAlign: "center",
      borderRadius: 18,
      padding: "10px 6px",
      fontSize: 11,
      fontWeight: 700,
      color: selected ? "#F9F8F6" : colors.foreground,
      background: selected ? colors.primary : colors.secondary,
    }}>
      {children}
    </div>
  );
}

function Message({ own, name, body, time }: { own: boolean; name: string; body: string; time: string }) {
  return (
    <div style={{
      width: "88%",
      alignSelf: own ? "flex-end" : "flex-start",
      border: `1px solid ${colors.border}`,
      borderRadius: 18,
      padding: 14,
      background: own ? colors.own : colors.card,
      boxShadow: "0 5px 16px rgba(40,56,51,.05)",
    }}>
      <div style={{ color: colors.muted, fontSize: 10, fontWeight: 700, marginBottom: 6 }}>{name}</div>
      <div style={{ color: colors.foreground, fontSize: 13, lineHeight: 1.5 }}>{body}</div>
      <div style={{ color: colors.muted, fontSize: 10, marginTop: 8, textAlign: "right" }}>{time}</div>
    </div>
  );
}

export function Current() {
  return (
    <main className="support-chat-group" style={{
      width: "100%",
      maxWidth: 402,
      height: "100vh",
      minHeight: 720,
      margin: "0 auto",
      display: "flex",
      flexDirection: "column",
      color: colors.foreground,
      background: colors.background,
      overflow: "hidden",
    }}>
      <div style={{ padding: "10px 20px 4px", fontSize: 12, fontWeight: 700 }}>10:52</div>
      <header style={{ padding: "13px 20px 12px" }}>
        <div style={{ fontSize: 22, lineHeight: 1.2, fontWeight: 800 }}>Support</div>
        <div style={{ marginTop: 4, color: colors.muted, fontSize: 12 }}>Help Center, live chat, and support tickets</div>
      </header>
      <nav aria-label="Support sections" style={{ display: "flex", gap: 7, padding: "0 14px 13px" }}>
        <Tab>Help Center</Tab><Tab selected>Live chat</Tab><Tab>Tickets</Tab>
      </nav>
      <section style={{
        margin: "0 14px 10px",
        padding: 15,
        background: colors.card,
        border: `1px solid ${colors.border}`,
        borderRadius: 18,
      }}>
        <div style={{ fontSize: 14, fontWeight: 700 }}>Investor support conversation</div>
        <div style={{ fontSize: 11, color: colors.muted, lineHeight: 1.45, marginTop: 5 }}>
          Replies refresh automatically while this screen is open.
        </div>
      </section>
      <section aria-label="Conversation" style={{
        flex: 1,
        minHeight: 0,
        overflow: "auto",
        display: "flex",
        flexDirection: "column-reverse",
        gap: 10,
        padding: "10px 14px",
        background: colors.background,
      }}>
        <Message own name="You" body="Could you confirm the latest shipment update?" time="10:52 AM" />
        <Message own={false} name="OG Exports Support" body="Hello! We’re checking the information for you." time="10:49 AM" />
        <Message own name="You" body="Hello…" time="10:42 AM" />
      </section>
      <footer style={{ padding: "10px 14px 18px" }}>
        <div style={{
          padding: 14,
          borderRadius: 18,
          background: colors.card,
          border: `1px solid ${colors.border}`,
        }}>
          <div style={{ minHeight: 44, padding: "12px 13px", borderRadius: 12, border: `1px solid ${colors.border}`, color: "#83908B", fontSize: 12 }}>
            Write to investor support…
          </div>
          <div style={{ marginTop: 10, padding: "12px 15px", borderRadius: 12, background: colors.primary, color: "#F9F8F6", textAlign: "center", fontSize: 13, fontWeight: 700 }}>
            Send message
          </div>
        </div>
      </footer>
    </main>
  );
}
