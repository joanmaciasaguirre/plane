/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useCallback, useEffect, useState } from "react";
import { observer } from "mobx-react";
import useSWR, { mutate } from "swr";
import { RefreshOutline } from "@makeplane/propel/icons";
// plane imports
import { useTranslation } from "@plane/i18n";
import { Button } from "@makeplane/propel/components/button";
import { Icon } from "@makeplane/propel/components/icon";
import { Pagination } from "@makeplane/propel/components/pagination";
import { EmptyStateCompact } from "@plane/blocks/empty-state";
import type { IExportData } from "@plane/types";
// components
import { DataTable } from "@/components/common/data-table";
import { useExportColumns } from "@/components/exporter/column";
import { ImportExportSettingsLoader } from "@/components/ui/loader/settings/import-and-export";
// services
import { WorklogReportService } from "@/services/worklog-report.service";

const worklogReportService = new WorklogReportService();

const PER_PAGE = 5;

export const worklogExportsSWRKey = (workspaceSlug: string, cursor: string, perPage: number) =>
  `worklog-exports-${workspaceSlug}-${cursor}-${perPage}`;

type Props = {
  workspaceSlug: string;
};

export const PreviousWorklogExports = observer(function PreviousWorklogExports(props: Props) {
  const { workspaceSlug } = props;
  // state
  const [cursor, setCursor] = useState(`${PER_PAGE}:0:0`);
  const [refreshing, setRefreshing] = useState(false);
  // hooks
  const { t } = useTranslation();
  const columns = useExportColumns();
  const pageIndex = Number.parseInt(cursor.split(":")[1] ?? "0", 10);
  const currentPage = Number.isNaN(pageIndex) ? 1 : pageIndex + 1;

  const { data: exports } = useSWR(worklogExportsSWRKey(workspaceSlug, cursor, PER_PAGE), () =>
    worklogReportService.getWorklogExports(workspaceSlug, cursor, PER_PAGE)
  );

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await mutate(worklogExportsSWRKey(workspaceSlug, cursor, PER_PAGE));
    } finally {
      setRefreshing(false);
    }
  }, [workspaceSlug, cursor]);

  useEffect(() => {
    const interval = setInterval(() => {
      if (
        Array.isArray(exports?.results) &&
        exports.results.some((result: IExportData) => result.status === "processing")
      ) {
        void handleRefresh();
      } else {
        clearInterval(interval);
      }
    }, 3000);
    return () => clearInterval(interval);
  }, [exports, handleRefresh]);

  return (
    <div>
      <div className="flex items-center justify-between pb-3">
        <h3 className="text-h6-medium text-primary">{t("worklog.report.previous_exports")}</h3>
        <Button
          variant="tertiary"
          size="sm"
          stretch="auto"
          onClick={() => void handleRefresh()}
          icon={<Icon icon={<RefreshOutline className={refreshing ? "animate-spin" : ""} />} />}
          label={refreshing ? t("refreshing") : t("refresh_status")}
        />
      </div>
      {!exports ? (
        <ImportExportSettingsLoader />
      ) : Array.isArray(exports.results) && exports.results.length > 0 ? (
        <div>
          <DataTable columns={columns} data={exports.results} keyExtractor={(rowData: IExportData) => rowData.id} />
          {exports.total_pages > 1 && (
            <div className="mt-4 flex justify-end">
              <Pagination
                page={currentPage}
                pageCount={exports.total_pages}
                onPageChange={(page) => setCursor(`${PER_PAGE}:${page - 1}:0`)}
                labels={{
                  root: t("aria_labels.pagination.root"),
                  previous: t("aria_labels.pagination.previous_page"),
                  next: t("aria_labels.pagination.next_page"),
                  page: (page) => t("aria_labels.pagination.go_to_page", { page }),
                }}
              />
            </div>
          )}
        </div>
      ) : (
        <EmptyStateCompact
          assetKey="export"
          title={t("settings_empty_state.exports.title")}
          description={t("settings_empty_state.exports.description")}
          align="center"
          rootClassName="rounded-lg border border-subtle bg-surface-1 py-10"
        />
      )}
    </div>
  );
});
