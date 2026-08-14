"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import ChatWindow from "@/components/chatbot/ChatWindow";
import Icon from "@/components/common/Icon";

const CHAT_HISTORY_KEY = "robotiokitChat";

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
