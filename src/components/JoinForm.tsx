"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import EmojiPicker from "./EmojiPicker";
import LanguageSwitch from "./LanguageSwitch";
import { useLanguage } from "@/lib/language";

interface Props {
  code: string;
  error?: string | null;
  onJoin: (
    name: string,
    emoji: string,
  ) => Promise<{ ok: boolean; takenEmojis?: string[] }> | void;
  onPeek: (code: string) => Promise<string[]>;
}

export default function JoinForm(props: Props) {
  const { t } = useLanguage();
  const code = props.code;
  const error = props.error;
  const onJoin = props.onJoin;
  const onPeek = props.onPeek;

  const [name, setName] = useState("");
  const [selectedEmoji, setSelectedEmoji] = useState("grinning");
  const [takenEmojis, setTakenEmojis] = useState<string[]>([]);

  useEffect(
    function () {
      if (code) {
        onPeek(code).then(function (taken) {
          if (taken) {
            setTakenEmojis(taken);
          }
        });
      }
    },
    [code, onPeek],
  );

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (name.trim()) {
      const res = await onJoin(name.trim(), selectedEmoji);
      if (res && !res.ok && res.takenEmojis) {
        setTakenEmojis(res.takenEmojis);
      }
    }
  }

  return (
    <div className="center-screen">
      <div className="stack" style={{ width: "min(440px, 100%)", gap: 20 }}>
        <div className="row" style={{ justifyContent: "space-between" }}>
          <Link href="/" className="home-brand">
            <img className="home-brand-mark" src="/icon.svg" alt="" />
            <span>World Seek</span>
          </Link>
          <LanguageSwitch />
        </div>

        <form onSubmit={handleSubmit} className="card stack">
          <div className="row" style={{ justifyContent: "space-between" }}>
            <div className="stack" style={{ gap: 4 }}>
              <span className="eyebrow">{t("Join the game")}</span>
              <h1 className="title" style={{ fontSize: 24 }}>
                World Seek
              </h1>
            </div>
            <span className="code-pill">{code}</span>
          </div>

          {error && (
            <p className="home-notice is-error" role="alert">
              {t(error)}
            </p>
          )}

          <div className="stack" style={{ gap: 6 }}>
            <label className="setting-label" htmlFor="join-player-name">
              {t("Your name label")}
            </label>
            <input
              id="join-player-name"
              className="player-name-input"
              type="text"
              placeholder={t("Enter your name...")}
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={24}
              required
              autoFocus
            />
          </div>

          <div className="stack" style={{ gap: 8 }}>
            <span className="setting-label">{t("Choose avatar")}</span>
            <EmojiPicker
              value={selectedEmoji}
              onChange={setSelectedEmoji}
              taken={takenEmojis}
            />
          </div>

          <button
            type="submit"
            className="btn-primary-large"
            disabled={!name.trim()}
          >
            <span>{t("Join")}</span>
            <ArrowRight size={16} strokeWidth={1.5} aria-hidden="true" />
          </button>
        </form>
      </div>
    </div>
  );
}
