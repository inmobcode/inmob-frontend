"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { History, LoaderCircle, Pause, Play, RefreshCw, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useFormat } from "@/i18n/format";
import { ApiError } from "@/lib/api/client";
import {
  deleteFeed,
  listFeedRuns,
  listFeeds,
  setFeedActive,
  syncFeed,
  type FeedRun,
  type ImportFeed,
} from "@/lib/api/imports";
import { getAccessToken } from "@/lib/auth/session";
import { parseApiDate } from "@/lib/dates";
import { cn } from "@/lib/utils";

const FEEDS_KEY = ["imports", "feeds"];

const STATUS_CLASS: Record<FeedRun["status"], string> = {
  OK: "bg-secondary text-primary",
  PARTIAL: "bg-highlight/20 text-foreground",
  HELD: "bg-highlight/20 text-foreground",
  FAILED: "bg-destructive/10 text-destructive",
};

function requireToken() {
  const token = getAccessToken();
  if (!token) throw new ApiError("No autenticado", 401);
  return token;
}

/** What one run did, in a line. */
function RunSummary({ run }: { run: FeedRun }) {
  const t = useTranslations("importer.sync");
  if (run.status === "FAILED") return <p className="text-sm text-destructive">{run.message}</p>;
  const counts = run.counts;
  if (!counts) return null;
  return (
    <p className="text-sm text-muted-foreground">
      {t("summary", {
        created: counts.create,
        updated: counts.update,
        unchanged: counts.unchanged,
        trashed: counts.trash,
        skipped: counts.skip,
        failed: counts.error,
      })}
    </p>
  );
}

function RunErrors({ run }: { run: FeedRun }) {
  const t = useTranslations("importer.sync");
  if (run.errors.length === 0) return null;
  return (
    <details className="text-sm">
      <summary className="cursor-pointer text-primary">{t("showErrors", { count: run.errors.length })}</summary>
      <ul className="mt-2 flex max-h-48 flex-col gap-1 overflow-y-auto text-destructive">
        {run.errors.map((item, index) => (
          <li key={index} className="break-words">
            {t("error", { row: item.row, reference: item.externalId ?? "—", error: item.error })}
          </li>
        ))}
      </ul>
    </details>
  );
}

function Runs({ feedId }: { feedId: string }) {
  const t = useTranslations("importer.sync");
  const { date } = useFormat();
  const { data, isLoading, error } = useQuery({
    queryKey: [...FEEDS_KEY, feedId, "runs"],
    queryFn: () => listFeedRuns(requireToken(), feedId),
  });

  if (isLoading) return <LoaderCircle className="size-4 animate-spin text-muted-foreground" />;
  if (error) return <p className="text-sm text-destructive">{t("failed")}</p>;
  return (
    <ul className="flex max-h-96 flex-col divide-y divide-foreground/5 overflow-y-auto border-t border-foreground/5">
      {data?.map((run) => (
        <li key={run.id} className="flex flex-col gap-1 py-3">
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <Badge className={STATUS_CLASS[run.status]}>{t(`status.${run.status}`)}</Badge>
            <span>{date(parseApiDate(run.createdAt), "dateTime")}</span>
            <span className="text-muted-foreground">{t(`trigger.${run.trigger}`)}</span>
          </div>
          <RunSummary run={run} />
          <RunErrors run={run} />
        </li>
      ))}
    </ul>
  );
}

function FeedCard({ feed }: { feed: ImportFeed }) {
  const t = useTranslations("importer.sync");
  const tc = useTranslations("common");
  const { date } = useFormat();
  const queryClient = useQueryClient();
  const [history, setHistory] = useState(false);
  const [confirm, setConfirm] = useState<"removals" | "delete" | null>(null);
  const last = feed.lastRun;

  const action = useMutation({
    mutationFn: async (kind: "sync" | "removals" | "toggle" | "delete") => {
      const token = requireToken();
      if (kind === "toggle") return void (await setFeedActive(token, feed.id, !feed.active));
      if (kind === "delete") return void (await deleteFeed(token, feed.id));
      return syncFeed(token, feed.id, kind === "removals");
    },
    onSuccess: (run) => {
      if (!run) return;
      if (run.status === "OK") toast.success(t("synced"));
      else toast.warning(t(`status.${run.status}`));
    },
    onError: (err) => toast.error(err instanceof ApiError ? err.message : t("failed")),
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: FEEDS_KEY });
      queryClient.invalidateQueries({ queryKey: ["properties"] });
    },
  });
  const busy = action.isPending;

  return (
    <li className="flex flex-col gap-3 rounded-2xl bg-card p-5 ring-1 ring-foreground/5">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-medium">{feed.source}</span>
        {last && <Badge className={STATUS_CLASS[last.status]}>{t(`status.${last.status}`)}</Badge>}
        {!feed.active && <Badge variant="outline">{t("paused")}</Badge>}
      </div>
      <p className="truncate text-sm text-muted-foreground" title={feed.url}>
        {feed.url}
      </p>
      <p className="text-sm">
        {feed.lastRunAt ? t("lastRun", { date: date(parseApiDate(feed.lastRunAt), "dateTime") }) : t("neverRun")}
        {feed.nextRunAt && (
          <span className="text-muted-foreground">
            {" · "}
            {t("nextRun", { date: date(parseApiDate(feed.nextRunAt), "dateTime") })}
          </span>
        )}
      </p>
      {last && <RunSummary run={last} />}
      {last && <RunErrors run={last} />}

      {last?.status === "HELD" && (
        <div className="flex flex-col items-start gap-2 rounded-xl bg-highlight/15 p-4">
          <p className="text-sm">{t("held", { count: last.counts?.held ?? 0 })}</p>
          <Button size="sm" variant="destructive" disabled={busy} onClick={() => setConfirm("removals")}>
            {t("approve")}
          </Button>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" disabled={busy} onClick={() => action.mutate("sync")}>
          <RefreshCw className={cn(busy && "animate-spin")} />
          {t("syncNow")}
        </Button>
        <Button size="sm" variant="outline" disabled={busy} onClick={() => action.mutate("toggle")}>
          {feed.active ? <Pause /> : <Play />}
          {feed.active ? t("pause") : t("resume")}
        </Button>
        <Button size="sm" variant="ghost" aria-expanded={history} onClick={() => setHistory((value) => !value)}>
          <History />
          {t("history")}
        </Button>
        <Button size="sm" variant="ghost" disabled={busy} onClick={() => setConfirm("delete")}>
          <Trash2 />
          {t("remove")}
        </Button>
      </div>

      {history && <Runs feedId={feed.id} />}

      <AlertDialog open={confirm !== null} onOpenChange={(open) => !open && setConfirm(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{confirm === "delete" ? t("removeTitle") : t("approve")}</AlertDialogTitle>
            <AlertDialogDescription>
              {confirm === "delete" ? t("removeText") : t("approveText")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{tc("cancel")}</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={() => confirm && action.mutate(confirm)}>
              {confirm === "delete" ? t("remove") : t("approve")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </li>
  );
}

/** The feeds kept in sync, with how each one is doing. Nothing shows while there are none. */
export function FeedList() {
  const t = useTranslations("importer.sync");
  const { data, error } = useQuery({
    queryKey: FEEDS_KEY,
    queryFn: () => listFeeds(requireToken()),
    // Automatic runs happen on the server: look again while the page is open.
    refetchInterval: 60_000,
  });

  if (error) return <p className="text-sm text-destructive">{t("failed")}</p>;
  if (!data?.length) return null;
  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <h2 className="font-display text-xl">{t("title")}</h2>
        <p className="text-sm text-muted-foreground">{t("lead")}</p>
      </div>
      <ul className="flex flex-col gap-3">
        {data.map((feed) => (
          <FeedCard key={feed.id} feed={feed} />
        ))}
      </ul>
    </section>
  );
}
