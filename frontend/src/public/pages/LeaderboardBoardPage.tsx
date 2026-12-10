import { useCallback, useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { EmpireDropItemsBg } from "../components/EmpireDropItemsBg";
import { LeaderboardShell } from "../components/LeaderboardShell";
import { usePageMeta } from "../hooks/usePageMeta";
import { validSlug } from "../lib/boards";
import type { BoardTheme } from "../lib/types";
import { NotFoundPage } from "./NotFoundPage";

export function LeaderboardBoardPage() {
  const { slug } = useParams<{ slug: string }>();
  const cleanSlug = validSlug(slug);
  const [missingSlug, setMissingSlug] = useState<string | null>(null);
  const [boardTheme, setBoardTheme] = useState<BoardTheme>("zeus");
  const boardMissing = Boolean(cleanSlug && missingSlug === cleanSlug);

  useEffect(() => {
    if (boardMissing) {
      delete document.body.dataset.boardTheme;
      return;
    }
    document.body.dataset.boardTheme = boardTheme;
    return () => {
      delete document.body.dataset.boardTheme;
    };
  }, [boardTheme, boardMissing]);

  const handleNotFoundChange = useCallback(
    (notFound: boolean) => {
      setMissingSlug((prev) => {
        if (!cleanSlug) return prev;
        if (notFound) return cleanSlug;
        return prev === cleanSlug ? null : prev;
      });
    },
    [cleanSlug],
  );

  usePageMeta({
    title: cleanSlug && !boardMissing ? "Leaderboard" : "Not found",
    pageClass: cleanSlug && !boardMissing ? "site--board" : "site--account",
  });

  if (!cleanSlug) {
    return <NotFoundPage />;
  }

  return (
    <section
      className={boardMissing ? undefined : "board-section board-section--page"}
      data-board-theme={boardMissing ? undefined : boardTheme}
      aria-label="Leaderboard"
    >
      {!boardMissing && (
        <div className="board-section__bg" aria-hidden="true">
          {boardTheme === "empiredrop" && <EmpireDropItemsBg />}
        </div>
      )}
      <LeaderboardShell
        slug={cleanSlug}
        switcher
        heading="h1"
        plain
        podiumArt
        zeusTheme
        onNotFoundChange={handleNotFoundChange}
        onBoardThemeChange={setBoardTheme}
      />
    </section>
  );
}
