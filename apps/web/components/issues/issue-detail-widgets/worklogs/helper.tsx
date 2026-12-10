/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useMemo } from "react";
import { useTranslation } from "@plane/i18n";
import { setToast } from "@plane/blocks/toast";
import type { TIssueWorklog } from "@plane/types";
// hooks
import { useIssueDetail } from "@/hooks/store/use-issue-detail";
import { useUser } from "@/hooks/store/user";

export type TWorklogOperations = {
  create: (data: { hours: number; logged_date: string; description: string }) => Promise<void>;
  remove: (worklogId: string) => Promise<void>;
};

export const useWorklogOperations = (workspaceSlug: string, projectId: string, issueId: string): TWorklogOperations => {
  const {
    worklog: { createWorklog, removeWorklog },
  } = useIssueDetail();
  const { t } = useTranslation();

  return useMemo(
    () => ({
      create: async (data) => {
        try {
          if (!workspaceSlug || !projectId || !issueId) throw new Error("Missing required fields");
          await createWorklog(workspaceSlug, projectId, issueId, {
            hours: data.hours.toFixed(2),
            logged_date: data.logged_date,
            description: data.description,
          } as Partial<TIssueWorklog>);
        } catch (_error) {
          setToast({ type: "error", title: t("common.toast.error"), message: t("worklog.error.log_failed") });
          throw _error;
        }
      },
      remove: async (worklogId) => {
        try {
          if (!workspaceSlug || !projectId || !issueId) throw new Error("Missing required fields");
          await removeWorklog(workspaceSlug, projectId, issueId, worklogId);
        } catch (_error) {
          setToast({ type: "error", title: t("common.toast.error"), message: t("worklog.error.remove_failed") });
        }
      },
    }),
    [workspaceSlug, projectId, issueId, createWorklog, removeWorklog, t]
  );
};

/** Whether the current user is one of this work item's assignees - only assignees may log time. */
export const useIsCurrentUserAssignee = (issueId: string): boolean => {
  const { data: currentUser } = useUser();
  const {
    issue: { getIssueById },
  } = useIssueDetail();
  const issue = getIssueById(issueId);
  return !!issue?.assignee_ids?.includes(currentUser?.id ?? "");
};

/** Decimal hours (e.g. "2.50") <-> whole hours + minutes, for the hours/minutes form inputs. */
export const decimalHoursToHoursMinutes = (hours: string | number): { hours: number; minutes: number } => {
  const value = typeof hours === "string" ? Number.parseFloat(hours) : hours;
  if (Number.isNaN(value) || value < 0) return { hours: 0, minutes: 0 };
  const wholeHours = Math.floor(value);
  const minutes = Math.round((value - wholeHours) * 60);
  // A rounding carry (e.g. 1.999h -> 60m) rolls over into the next hour.
  return minutes === 60 ? { hours: wholeHours + 1, minutes: 0 } : { hours: wholeHours, minutes };
};

export const hoursMinutesToDecimalHours = (hours: number, minutes: number): number =>
  Math.round((hours + minutes / 60) * 100) / 100;

export const formatLoggedHours = (hours: string | number): string => {
  const { hours: h, minutes: m } = decimalHoursToHoursMinutes(hours);
  if (h === 0 && m === 0) return "0h";
  return [h > 0 ? `${h}h` : null, m > 0 ? `${m}m` : null].filter(Boolean).join(" ");
};
