"use client";

import { useGame } from "@/lib/useGame";
import { useTextChat } from "@/lib/useTextChat";
import { useVoiceChat } from "@/lib/useVoiceChat";
import { useReactions } from "@/lib/useReactions";
import GameMenu from "./GameMenu";
import JoinForm from "./JoinForm";
import Lobby from "./Lobby";
import HidingPhase from "./HidingPhase";
import FindingPhase from "./FindingPhase";
import ResultsPhase from "./ResultsPhase";
import FinalScores from "./FinalScores";
import TextChat from "./TextChat";
import VoiceChat from "./VoiceChat";
import ReactionBar from "./ReactionBar";
import RoundStartNotice from "./RoundStartNotice";
import AmbientMusic from "./AmbientMusic";
import { useLanguage } from "@/lib/language";
import { useState, useEffect, useRef } from "react";
import { Eye } from "lucide-react";

export default function GameRoom(props: { code: string }) {
  const { t } = useLanguage();
  const code = props.code;
  const game = useGame(code);

  const settings = game.state ? game.state.settings : null;
  const textChatEnabled = settings ? settings.textChat : false;
  const voiceChatEnabled = settings ? settings.voiceChat : false;

  const textChat = useTextChat(textChatEnabled);
  const players = game.state ? game.state.players : [];
  const youId = game.state ? game.state.youId : "";

  const voice = useVoiceChat(voiceChatEnabled, players, youId);
  // Reactions are a social feature, not a chat one: they work whenever the
  // room is in a round, even with text chat switched off.
  const inRound = game.state
    ? game.state.phase === "hiding" || game.state.phase === "finding"
    : false;
  const reactions = useReactions(inRound);
  
  // Сохраняем текущий чит, чтобы передать его в результаты
  const [currentCaseHint, setCurrentCaseHint] = useState<any>(null);
  const prevRoundKeyRef = useRef<number | null>(null);

  // Сбрасываем чит только при смене раунда/хода (roundKey) или уходе в лобби/прятки,
  // чтобы выход другого игрока (падение guessedCount до 0) не стирал открытый кейс.
  useEffect(() => {
    const phase = game.state?.phase;
    const rk = game.state?.roundKey ?? null;
    if (phase === "lobby" || phase === "hiding") {
      setCurrentCaseHint(null);
    } else if (rk !== null && prevRoundKeyRef.current !== null && rk !== prevRoundKeyRef.current) {
      setCurrentCaseHint(game.state?.yourCaseHint ?? null);
    } else if (game.state?.yourCaseHint && !currentCaseHint) {
      setCurrentCaseHint(game.state.yourCaseHint);
    }
    prevRoundKeyRef.current = rk;
  }, [game.state?.phase, game.state?.roundKey, game.state?.yourCaseHint, currentCaseHint]);


  if (game.status === "connecting") {
    return (
      <div className="center-screen">
        <p className="muted">{t("Connecting…")}</p>
      </div>
    );
  }

  if (game.status === "need-join" || !game.state) {
    return (
      <JoinForm
        code={code}
        error={game.error}
        onJoin={game.join}
        onPeek={game.peek}
      />
    );
  }

  const s = game.state;

  function renderPhase() {
    switch (s.phase) {
      case "lobby":
        return (
          <Lobby
            state={s}
            onStart={game.start}
            onUpdateSettings={game.updateSettings}
            onUpdatePlayerMovement={game.updatePlayerMovement}
            speakingIds={voice.speakingIds}
          />
        );
      case "hiding":
        return (
          <HidingPhase
            state={s}
            onHide={game.hide}
            onAutoHide={game.autoHide}
            onValidateHide={game.validateHide}
            speakingIds={voice.speakingIds}
          />
        );
      case "finding":
        return (
          <FindingPhase
            state={s}
            onGuess={game.guess}
            onPreview={game.previewGuess}
            onView={game.syncView}
            onOpenCase={game.openCase}
            onCaseOpened={setCurrentCaseHint} // Сохраняем чит
            onShareCaseHint={game.shareCaseHint}
            onSpellConsumed={game.consumeSpell}
            onSpellsGranted={game.grantSpells}
          />
        );
      case "results":
        // Передаем сохраненный чит в результаты
        return <ResultsPhase state={s} onNext={game.nextRound} caseHint={currentCaseHint} />;
      case "finished":
        return (
          <FinalScores
            state={s}
            onReturnToLobby={game.returnToLobby}
            onRematch={game.rematch}
          />
        );
      default:
        return null;
    }
  }

  return (
    <>
      {renderPhase()}
      {(s.phase === "hiding" || s.phase === "finding") && (
        <RoundStartNotice
          key={s.phase + "-" + s.roundKey}
          round={s.currentRound + 1}
          label={
            s.phase === "hiding"
              ? `${t("Cycle")} ${s.currentRound + 1} — ${t("Pick your hiding spot")}`
              : !s.serverPickedLocation && (s.totalSubRounds ?? 0) > 0
                ? `${t("Round")} ${s.currentRound + 1}.${(s.subRound ?? 0) + 1} ${t("started!")}`
                : undefined
          }
        />
      )}
      <GameMenu
        isGameMaster={s.youAreGameMaster}
        isSpectator={s.youAreSpectator}
        onLeave={game.leave}
        onClose={game.close}
        onForceAdvance={game.forceAdvance}
        canForceAdvance={s.phase === "hiding" || s.phase === "finding"}
        players={s.players}
        youId={s.youId}
        kickVotes={s.kickVotes}
        kickVotesNeeded={s.kickVotesNeeded}
        kickThresholds={s.kickThresholds}
        yourKickVotes={s.yourKickVotes}
        onVoteKick={game.voteKick}
      />
      <AmbientMusic active={s.phase === "hiding" || s.phase === "finding"} />
      {!game.connected && (
        <div className="reconnect-banner">{t("Reconnecting...")}</div>
      )}
      {s.youAreSpectator && s.phase !== "lobby" && (
        <div className="spectator-banner">
          <Eye size={16} strokeWidth={1.5} aria-hidden="true" />
          <span>
            {t("Spectating")} — {t("You joined mid-game, so you're watching this one. You'll get a seat in the next game.")}
          </span>
        </div>
      )}

      {inRound && (
        <ReactionBar reactions={reactions.reactions} onSend={reactions.send} />
      )}

      {voiceChatEnabled && (
        <VoiceChat {...voice} myId={s.youId} players={s.players} />
      )}

      {textChatEnabled && (
        <TextChat
          messages={textChat.messages}
          onSend={textChat.send}
          unreadCount={textChat.unreadCount}
          onSetOpen={textChat.setOpen}
          hasVoice={voiceChatEnabled}
        />
      )}
    </>
  );
}