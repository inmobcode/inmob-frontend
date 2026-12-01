"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { LoaderCircle, Lock } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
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
import { Button } from "@/components/ui/button";
import { upgradeTrial, type PlanFeature, type PlanResource } from "@/lib/api/billing";
import { ApiError } from "@/lib/api/client";
import { getAccessToken, useSessionUser } from "@/lib/auth/session";
import { useBilling } from "@/lib/use-billing";
import { cn } from "@/lib/utils";

/**
 * From the free trial to Pro right away. It charges the card, so it asks first.
 * Only the owner manages the subscription: everyone else is told to ask them.
 */
export function UpgradeButton() {
  const t = useTranslations("billing.upgrade");
  const tc = useTranslations("common");
  const user = useSessionUser();
  const queryClient = useQueryClient();
  const [confirming, setConfirming] = useState(false);

  const mutation = useMutation({
    mutationFn: () => {
      const token = getAccessToken();
      if (!token) throw new ApiError("No session", 401);
      return upgradeTrial(token);
    },
    onSuccess: (status) => {
      queryClient.setQueryData(["billing"], status);
      toast.success(t("done"));
    },
    onError: (err) => toast.error(err instanceof ApiError ? err.message : t("failed")),
  });

  if (!user) return null;
  if (user.role !== "OWNER") return <p className="text-sm text-muted-foreground">{t("askOwner")}</p>;

  return (
    <>
      <Button type="button" disabled={mutation.isPending} onClick={() => setConfirming(true)}>
        {mutation.isPending && <LoaderCircle className="animate-spin" />}
        {t("button")}
      </Button>
      <AlertDialog open={confirming} onOpenChange={setConfirming}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("confirmTitle")}</AlertDialogTitle>
            <AlertDialogDescription>{t("confirmText")}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{tc("cancel")}</AlertDialogCancel>
            <AlertDialogAction onClick={() => mutation.mutate()}>{t("confirm")}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

/** "This is Pro": what's locked and the way to unlock it. */
export function UpgradeNotice({ title, text, className }: { title: string; text: string; className?: string }) {
  return (
    <div className={cn("flex flex-col items-start gap-3 rounded-3xl bg-card p-6 ring-1 ring-foreground/5", className)}>
      <Lock className="size-5 text-muted-foreground" aria-hidden />
      <div className="flex flex-col gap-1">
        <p className="font-medium">{title}</p>
        <p className="text-sm text-pretty text-muted-foreground">{text}</p>
      </div>
      <UpgradeButton />
    </div>
  );
}

/** A page that only some plans include. Its content isn't mounted (nor fetched) when locked. */
export function PlanGate({ feature, children }: { feature: Extract<PlanFeature, "reports" | "reviews">; children: React.ReactNode }) {
  const t = useTranslations("billing.upgrade");
  const { data: billing, isLoading } = useBilling();
  if (isLoading) return null;
  // If the plan couldn't be read, the page shows: the API is what enforces it.
  if (!billing || billing.features[feature]) return children;
  return <UpgradeNotice className="max-w-xl" title={t(`${feature}.title`)} text={t(`${feature}.text`)} />;
}

/**
 * How much of a plan's limit is used. Nothing shows on plans without that limit.
 * `listed` is how many the page's list has: when it changes, the count is read again.
 */
export function PlanUsage({ resource, listed }: { resource: PlanResource; listed?: number }) {
  const t = useTranslations("billing.upgrade");
  const { data: billing, refetch } = useBilling();
  useEffect(() => {
    void refetch();
  }, [listed, refetch]);
  const limit = billing?.limits[resource];
  if (!billing || limit == null) return null;
  const count = billing.usage[resource];

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-card px-5 py-3 ring-1 ring-foreground/5">
      <p className="text-sm">
        {t(`${resource}.usage`, { used: count, limit })}
        {count >= limit && <span className="text-muted-foreground"> {t(`${resource}.full`)}</span>}
      </p>
      <UpgradeButton />
    </div>
  );
}
