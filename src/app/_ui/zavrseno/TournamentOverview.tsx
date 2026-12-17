"use client";

import {useTournamentResults} from "@/app/_hooks/useTournaments";
import {isSafeUrl} from "@/app/_lib/nights";
import {count, NOUN, plural} from "@/app/_lib/ui/text";
import {formatChange} from "@/app/_lib/ui/ratings";
import {heroOf, shortDate, totalsOf, tournamentGames, tournamentRows, tournamentWinnerLine} from "@/app/_lib/ui/zavrseno";
import {TournamentCard} from "@/app/_interfaces/tournament";
import {Card, ErrorNote, LoadingRows} from "@/app/_ui/sp";
import React from "react";
import {OverviewHero, OverviewList, playersLine} from "./ZavrsenoParts";

// A finished tournament's start screen under its head (canvas NZ T1 and T2; DECISIONS 176): the navy card (Vaš turnir
// when the viewer's team played it, otherwise the winner with the 2nd and 3rd), then its rows.
export default function TournamentOverview({t}: {t: Pick<TournamentCard, "id" | "name" | "date" | "teams" | "location">}) {
  const {results: r, error, reload} = useTournamentResults(t.id);
  if (error && !r) return <ErrorNote onRetry={reload}>{error}</ErrorNote>;
  if (!r)
    return (
      <Card>
        <LoadingRows rows={5} height={56} />
      </Card>
    );
  const hero = heroOf(r.standings, r.my_team_id, r.my_rating_change ?? null);
  const games = tournamentGames(r);
  const mine = r.my_team_id != null ? totalsOf(games, r.my_team_id) : null;
  const winner = r.standings[0]?.team.team_name ?? null;
  const meta = [shortDate(t.date), t.location.name].filter(Boolean).join(" · ");
  const url = t.location.url && isSafeUrl(t.location.url) ? t.location.url : null;
  const rows = tournamentRows({
    id: t.id,
    teams: t.teams,
    winner,
    myPlace: hero?.kind === "mine" ? hero.place : null,
    myRecord: mine,
    myKolos: games.length,
    place: t.location.name ? {name: t.location.name, url} : null,
  });
  const wins = (n: number) => count(n, NOUN.pobjeda);
  return (
    <>
      {hero && (
        <OverviewHero
          hero={hero}
          title="Vaš turnir"
          winnerTitle="Pobjednik"
          meta={meta}
          tiles={
            hero.kind === "mine"
              ? [
                  {value: String(hero.record.wins), label: plural(hero.record.wins, ...NOUN.pobjeda)},
                  {value: String(hero.record.losses), label: plural(hero.record.losses, "poraz", "poraza", "poraza")},
                  {value: formatChange(hero.diff), label: "razlika"},
                ]
              : []
          }
          podiumFigure={(p) => `${wins(p.record.wins)} · ${formatChange(p.diff)}`}
          footer={
            hero.kind === "mine" ? (
              (() => {
                const line = tournamentWinnerLine(hero.place, r.standings, r.rounds);
                return line ? (
                  <>
                    Pobjednik: <strong>{line.team}</strong> · {line.text}
                  </>
                ) : (
                  playersLine(hero.players)
                );
              })()
            ) : (
              [count(hero.of, NOUN.ekipa), count(r.rounds, NOUN.kolo)].join(" · ")
            )
          }
        />
      )}
      <OverviewList label="Turnir" rows={rows} />
    </>
  );
}
