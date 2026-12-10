import { useEffect, useState } from "react";
import { EmpireDropItemsBg } from "../components/EmpireDropItemsBg";
import { LeaderboardShell } from "../components/LeaderboardShell";
import { usePageMeta } from "../hooks/usePageMeta";
import type { BoardTheme } from "../lib/types";

export function LeaderboardsIndexPage() {
  usePageMeta({ title: "Leaderboards", pageClass: "site--board" });
  const [boardTheme, setBoardTheme] = useState<BoardTheme>("zeus");

  useEffect(() => {
    document.body.dataset.boardTheme = boardTheme;
    return () => {
      delete document.body.dataset.boardTheme;
    };
  }, [boardTheme]);

  return (
    <section
      className="board-section board-section--page"
      data-board-theme={boardTheme}
      aria-label="Leaderboards"
    >
      <div className="board-section__bg" aria-hidden="true">
        {boardTheme === "empiredrop" && <EmpireDropItemsBg />}
      </div>
      <LeaderboardShell
        slug=""
        switcher
        heading="h1"
        plain
        podiumArt
        zeusTheme
        onBoardThemeChange={setBoardTheme}
      />
    </section>
  );
}
