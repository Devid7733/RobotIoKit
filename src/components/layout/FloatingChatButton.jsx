"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import Icon from "@/components/common/Icon";

const CHAT_HISTORY_KEY = "robotiokitChat";

function ChatWindowLoadingShell() {
  return (
    <div
      className="flex h-[100dvh] w-screen flex-col overflow-hidden bg-white shadow-2xl sm:h-[600px] sm:w-[400px] sm:rounded-2xl"
      role="status"
      aria-live="polite"
      aria-label="Loading Robot Assistant"
    >
      <div className="h-[calc(3.5rem+env(safe-area-inset-top))] shrink-0 bg-brand-blue pt-[env(safe-area-inset-top)] sm:h-16 sm:pt-0" />
      <div className="flex flex-1 items-center justify-center gap-3 text-sm font-medium text-slate-600">
        <span className="h-5 w-5 animate-spin rounded-full border-2 border-brand-blue/25 border-t-brand-blue" aria-hidden="true" />
        Loading assistant...
      </div>
      <div className="h-[calc(4.5rem+env(safe-area-inset-bottom))] shrink-0 border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)] sm:h-[4.5rem] sm:pb-0" />
    </div>
  );
}

const loadChatWindow = () => import("@/components/chatbot/ChatWindow");
const ChatWindow = dynamic(loadChatWindow, {
  ssr: false,
  loading: ChatWindowLoadingShell
});

function getCurrentRouteKey() {
  return `${window.location.pathname}${window.location.search}`;
}

function isCurrentChatHistoryEntry() {
  const chatState = window.history.state?.[CHAT_HISTORY_KEY];
  return Boolean(chatState?.open && chatState.routeKey === getCurrentRouteKey());
}

export default function FloatingChatButton() {
  const pathname = usePathname();
  const [isOpen, setIsOpen] = useState(false);
  const openButtonRef = useRef(null);
  const wasOpenRef = useRef(false);

  const syncOpenState = useCallback(() => {
    setIsOpen(isCurrentChatHistoryEntry());
  }, []);

  const openChat = useCallback(() => {
    if (isCurrentChatHistoryEntry()) {
      setIsOpen(true);
      return;
    }

    window.history.pushState(
      {
        ...window.history.state,
        [CHAT_HISTORY_KEY]: {
          open: true,
          routeKey: getCurrentRouteKey()
        }
      },
      "",
      window.location.href
    );
    setIsOpen(true);
  }, []);

  const closeChat = useCallback(() => {
    if (isCurrentChatHistoryEntry()) {
      window.history.back();
      return;
    }

    setIsOpen(false);
  }, []);

  useEffect(() => {
    syncOpenState();
  }, [pathname, syncOpenState]);

  useEffect(() => {
    window.addEventListener("popstate", syncOpenState);
    return () => window.removeEventListener("popstate", syncOpenState);
  }, [syncOpenState]);

  useEffect(() => {
    if (!isOpen) {
      return undefined;
    }

    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        closeChat();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [closeChat, isOpen]);

  useEffect(() => {
    if (!isOpen) {
      return undefined;
    }

    const mobileMedia = window.matchMedia("(max-width: 639px)");
    const previousOverflow = document.body.style.overflow;

    const syncBodyScroll = () => {
      document.body.style.overflow = mobileMedia.matches ? "hidden" : previousOverflow;
    };

    syncBodyScroll();
    mobileMedia.addEventListener("change", syncBodyScroll);

    return () => {
      mobileMedia.removeEventListener("change", syncBodyScroll);
      document.body.style.overflow = previousOverflow;
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen && wasOpenRef.current) {
      openButtonRef.current?.focus();
    }
    wasOpenRef.current = isOpen;
  }, [isOpen]);

  return (
    <div className={isOpen ? "fixed inset-0 z-50 sm:inset-auto sm:bottom-6 sm:right-6" : "fixed bottom-3 right-3 z-50 sm:bottom-6 sm:right-6"}>
      {isOpen ? (
        <ChatWindow onClose={closeChat} />
      ) : (
        <button
          ref={openButtonRef}
          type="button"
          onClick={openChat}
          onPointerEnter={loadChatWindow}
          onPointerDown={loadChatWindow}
          onFocus={loadChatWindow}
          className="group flex items-center gap-3 rounded-full bg-brand-blue px-3 py-3 text-white shadow-[0_18px_44px_rgba(37,99,235,0.36)] transition hover:-translate-y-0.5 hover:bg-[#163fe0] focus:outline-none focus:ring-4 focus:ring-brand-blue/20 sm:px-4"
          aria-label="Open Robot Assistant"
        >
          <span className="relative flex h-11 w-11 items-center justify-center rounded-full bg-white/15 ring-1 ring-white/20">
            <Icon name="chat" className="h-6 w-6" />
            <span className="absolute right-1 top-1 h-3 w-3 rounded-full border-2 border-brand-blue bg-brand-orange" />
          </span>
          <span className="hidden pr-1 text-left sm:block">
            <span className="block text-sm font-semibold leading-4">Robot Assistant</span>
            <span className="block text-xs text-blue-100">Need help?</span>
          </span>
        </button>
      )}
    </div>
  );
}
