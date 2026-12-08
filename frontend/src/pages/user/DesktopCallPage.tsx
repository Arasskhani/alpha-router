import ChatPanel from "../../components/ChatPanel";

/** Windows desktop: voice-only conversation (separate from text chat). */
export default function DesktopCallPage() {
  return <ChatPanel desktopCallSurface hideChatSidebar enableModelChrome />;
}