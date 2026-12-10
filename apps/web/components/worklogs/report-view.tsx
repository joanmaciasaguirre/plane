/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useMemo, useState } from "react";
import { observer } from "mobx-react";
import useSWR, { mutate } from "swr";
// plane imports
import { useTranslation } from "@plane/i18n";
import { Button } from "@makeplane/propel/components/button";
import { Select, SelectContent, SelectItem, SelectList, SelectTrigger } from "@makeplane/propel/components/select";
import { BarChart } from "@plane/blocks/charts/bar-chart";
import { EmptyStateCompact } from "@plane/blocks/empty-state";
import { Loader } from "@plane/blocks/skeleton";
import { setToast } from "@plane/blocks/toast";
import type { TIssueWorklogReportGroupBy, TIssueWorklogReportRow } from "@plane/types";
import { renderFormattedDate } from "@plane/utils";
// components
import { DataTable } from "@/components/common/data-table";
import { formatLoggedHours } from "@/components/issues/issue-detail-widgets/worklogs/helper";
// services
import { WorklogReportService } from "@/services/worklog-report.service";
// local imports
import { PreviousWorklogExports, worklogExportsSWRKey } from "./previous-exports";

const worklogReportService = new WorklogReportService();

type TDuration = "all" | "7" | "30" | "90";

const DURATION_TO_START_DATE: Record<TDuration, string | undefined> = {
  all: undefined,
  "7": isoDaysAgo(7),
  "30": isoDaysAgo(30),
  "90": isoDaysAgo(90),
};

function isoDaysAgo(days: number): string {
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

type Props = {
  workspaceSlug: string;
  projectId?: string;
};

export const WorklogReportView = observer(function WorklogReportView(props: Props) {
  const { workspaceSlug, projectId } = props;
  // state
  const [groupBy, setGroupBy] = useState<TIssueWorklogReportGroupBy>("user");
  const [duration, setDuration] = useState<TDuration>("30");
  const [exporting, setExporting] = useState(false);
  // hooks
  const { t } = useTranslation();

  const startDate = DURATION_TO_START_DATE[duration];
  const reportSWRKey = `worklog-report-${workspaceSlug}-${projectId ?? "workspace"}-${groupBy}-${duration}`;
  const { data: report, isLoading } = useSWR(reportSWRKey, () =>
    projectId
      ? worklogReportService.getProjectWorklogReport(workspaceSlug, projectId, {
          group_by: groupBy,
          start_date: startDate,
        })
      : worklogReportService.getWorkspaceWorklogReport(workspaceSlug, { group_by: groupBy, start_date: startDate })
  );

  const labelForKey = useMemo(() => {
    const details = report?.details ?? [];
    if (groupBy === "user") {
      const map = new Map(
        (details as { id: string; display_name: string; first_name: string; last_name: string }[]).map((user) => [
          user.id,
          `${user.first_name} ${user.last_name}`.trim() || user.display_name,
        ])
      );
      return (key: string) => map.get(key) ?? key;
    }
    if (groupBy === "issue") {
      const map = new Map(
        (details as { id: string; name: string; sequence_id: number; project__identifier: string }[]).map((issue) => [
          issue.id,
          `${issue.project__identifier}-${issue.sequence_id} ${issue.name}`,
        ])
      );
      return (key: string) => map.get(key) ?? key;
    }
    return (key: string) => renderFormattedDate(key) ?? key;
  }, [report, groupBy]);

  const chartData = useMemo(
    () =>
      (report?.data ?? []).map((row) => ({
        key: row.key,
        name: labelForKey(row.key),
        total_hours: Number(row.total_hours),
      })),
    [report, labelForKey]
  );

  const groupByOptions: { value: TIssueWorklogReportGroupBy; label: string }[] = [
    { value: "user", label: t("worklog.report.group_by_user") },
    { value: "day", label: t("worklog.report.group_by_day") },
    { value: "issue", label: t("worklog.report.group_by_issue") },
  ];
  const durationOptions: { value: TDuration; label: string }[] = [
    { value: "7", label: t("worklog.report.duration_7") },
    { value: "30", label: t("worklog.report.duration_30") },
    { value: "90", label: t("worklog.report.duration_90") },
    { value: "all", label: t("worklog.report.duration_all") },
  ];
  const columnLabel =
    groupBy === "user"
      ? t("worklog.report.column_member")
      : groupBy === "day"
        ? t("worklog.report.column_day")
        : t("worklog.report.column_issue");

  const handleExport = async () => {
    setExporting(true);
    try {
      await worklogReportService.exportWorklogs(workspaceSlug, {
        provider: "csv",
        project: projectId ? [projectId] : [],
      });
      setToast({ type: "success", title: t("common.toast.success"), message: t("worklog.report.export_success") });
      void mutate(worklogExportsSWRKey(workspaceSlug, "5:0:0", 5));
    } catch (_error) {
      setToast({ type: "error", title: t("common.toast.error"), message: t("common.something_went_wrong") });
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="flex h-full w-full flex-col gap-6 overflow-y-auto p-page-x py-page-y">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Select<TIssueWorklogReportGroupBy>
            items={groupByOptions}
            value={groupBy}
            onValueChange={(value) => setGroupBy(value as TIssueWorklogReportGroupBy)}
          >
            <SelectTrigger size="md" variant="ghost" placeholder={t("worklog.report.group_by")} />
            <SelectContent side="bottom" align="start">
              <SelectList>
                {groupByOptions.map((option) => (
                  <SelectItem key={option.value} value={option.value} size="md" label={option.label} />
                ))}
              </SelectList>
            </SelectContent>
          </Select>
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
        <Button
          variant="secondary"
          size="md"
          stretch="auto"
          loading={exporting}
          label={t("worklog.report.export")}
          onClick={() => void handleExport()}
        />
      </div>

      {isLoading ? (
        <Loader className="flex items-end gap-3">
          <Loader.Item width="100%" height="280px" />
        </Loader>
      ) : chartData.length === 0 ? (
        <EmptyStateCompact assetKey="worklog" title={t("worklog.report.no_data")} />
      ) : (
        <>
          <BarChart
            className="h-[300px] w-full"
            margin={{ top: 20, right: 30, bottom: 5, left: 0 }}
            data={chartData}
            bars={[
              {
                key: "total_hours",
                label: t("worklog.report.total_hours"),
                stackId: "bar-one",
                fill: "#3b82f6",
                textClassName: "",
                showPercentage: false,
                showTopBorderRadius: () => true,
                showBottomBorderRadius: () => true,
              },
            ]}
            xAxis={{ key: "name", label: columnLabel }}
            yAxis={{ key: "total_hours", label: t("worklog.report.total_hours") }}
            barSize={24}
          />
          <DataTable<TIssueWorklogReportRow>
            columns={[
              { key: "dimension", content: columnLabel, tdRender: (row) => labelForKey(row.key) },
              {
                key: "hours",
                content: t("worklog.report.total_hours"),
                tdRender: (row) => formatLoggedHours(row.total_hours),
              },
            ]}
            data={report?.data ?? []}
            keyExtractor={(row) => row.key}
          />
        </>
      )}

      <PreviousWorklogExports workspaceSlug={workspaceSlug} />
    </div>
  );
});
