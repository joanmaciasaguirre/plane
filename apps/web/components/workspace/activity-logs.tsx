/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useState } from "react";
import { observer } from "mobx-react";
import useSWRInfinite from "swr/infinite";
// plane imports
import { Button } from "@makeplane/propel/components/button";
import { Select, SelectContent, SelectItem, SelectList, SelectTrigger } from "@makeplane/propel/components/select";
import { EmptyStateCompact } from "@plane/blocks/empty-state";
import { useTranslation } from "@plane/i18n";
// components
import { MemberSelect } from "@/components/dropdowns/member/member-select";
import { ProjectSelect } from "@/components/dropdowns/project/project-select";
import { ActivityList } from "@/components/profile/activity/activity-list";
import { ActivitySettingsLoader } from "@/components/ui/loader/settings/activity";
// services
import { UserService } from "@/services/user.service";

const userService = new UserService();

const PER_PAGE = 50;
const DAY_IN_MS = 24 * 60 * 60 * 1000;

type TDuration = "7" | "30" | "90" | "all";

type Props = {
  workspaceSlug: string;
};

export const WorkspaceActivityLogs = observer(function WorkspaceActivityLogs(props: Props) {
  const { workspaceSlug } = props;
  const { t } = useTranslation();
  // filters
  const [projectIds, setProjectIds] = useState<string[]>([]);
  const [memberIds, setMemberIds] = useState<string[]>([]);
  const [duration, setDuration] = useState<TDuration>("30");

  const durationOptions: { value: TDuration; label: string }[] = [
    { value: "7", label: t("worklog.report.duration_7") },
    { value: "30", label: t("worklog.report.duration_30") },
    { value: "90", label: t("worklog.report.duration_90") },
    { value: "all", label: t("worklog.report.duration_all") },
  ];

  const { data, error, size, setSize, isValidating, mutate } = useSWRInfinite(
    (page: number) => ["WORKSPACE_ACTIVITY_LOGS", workspaceSlug, projectIds, memberIds, duration, page] as const,
    ([, slug, project, member, days, page]) =>
      userService.getWorkspaceActivityLogs(slug, {
        per_page: PER_PAGE,
        cursor: `${PER_PAGE}:${page}:0`,
        project,
        member,
        start_date:
          days === "all" ? undefined : new Date(Date.now() - Number(days) * DAY_IN_MS).toISOString().slice(0, 10),
      })
  );

  const isLoadingMore = isValidating && !!data && data.length < size;

  return (
    <div className="flex h-full w-full flex-col overflow-y-auto p-page-x py-page-y">
      <div className="flex flex-wrap items-center gap-3 pb-2">
        <ProjectSelect
          multiple
          value={projectIds}
          onChange={setProjectIds}
          variant="pill-md"
          placeholder={t("common.projects")}
        />
        <MemberSelect
          multiple
          value={memberIds}
          onChange={setMemberIds}
          variant={memberIds.length ? "avatar-group-md" : "pill-md"}
          placeholder={t("common.members")}
        />
        <Select<TDuration>
          items={durationOptions}
          value={duration}
          onValueChange={(value) => setDuration(value as TDuration)}
        >
          <SelectTrigger size="md" variant="ghost" placeholder={t("worklog.report.duration")} />
          <SelectContent side="bottom" align="start">
            <SelectList>
              {durationOptions.map((option) => (
                <SelectItem key={option.value} value={option.value} size="md" label={option.label} />
              ))}
            </SelectList>
          </SelectContent>
        </Select>
      </div>

      {error && !data ? (
        <EmptyStateCompact
          assetKey="activity"
          title={t("common.something_went_wrong")}
          assetClassName="size-20"
          actions={[{ label: t("common.retry"), variant: "secondary", onClick: () => void mutate() }]}
        />
      ) : !data ? (
        <ActivitySettingsLoader />
      ) : data[0]?.results.length === 0 ? (
        <EmptyStateCompact
          assetKey="activity"
          title={t("activity_empty_state.no_activity")}
          assetClassName="size-20"
          rootClassName="py-10"
        />
      ) : (
        <>
          {data.map((page) => (
            <ActivityList key={page.next_cursor} activity={page} />
          ))}
          {data.at(-1)?.next_page_results && (
            <div className="flex w-full items-center justify-center py-3">
              <Button
                variant="ghost"
                size="sm"
                stretch="auto"
                loading={isLoadingMore}
                label={t("common.load_more")}
                onClick={() => void setSize(size + 1)}
              />
            </div>
          )}
        </>
      )}
    </div>
  );
});
